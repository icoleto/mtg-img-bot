import { AttachmentBuilder, Client, GatewayIntentBits, MessageFlags, type Message } from 'discord.js';
import sharp from 'sharp';
import type { Config } from './config';
import { composeRow } from './compose';
import { extractRefs } from './extractRefs';
import { filenameFromUrl, ImageService, ImageError } from './images';
import { buildLinksLine } from './links';
import type { Logger } from './log';
import { ScryfallClient } from './scryfall';
import type { DownloadedCard, UnresolvedCard } from './types';

interface BuiltAttachment {
  file: AttachmentBuilder;
  name: string;
  bytes: number;
  dimensions?: string;
}

export function createDiscordClient(config: Config, logger: Logger): Client {
  const scryfall = new ScryfallClient(config.cardImageSize, {
    userAgent: config.scryfallUserAgent,
    ttlMs: config.cacheTtlMs,
    maxEntries: config.cacheMaxEntries
  });
  const images = new ImageService({
    userAgent: config.scryfallUserAgent,
    ttlMs: config.cacheTtlMs,
    maxEntries: config.cacheMaxEntries
  });

  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
  });

  client.on('messageCreate', (message) => {
    void handleMessageSafely(message, config, scryfall, images, logger);
  });

  return client;
}

async function handleMessageSafely(
  message: Message,
  config: Config,
  scryfall: ScryfallClient,
  images: ImageService,
  logger: Logger
): Promise<void> {
  try {
    await handleMessage(message, config, scryfall, images, logger);
  } catch (error) {
    logger.error('[discord] error al gestionar mensaje', error);
    try {
      await message.reply({
        content: 'No pude procesar esa solicitud. Inténtalo de nuevo.',
        allowedMentions: { parse: [], repliedUser: false }
      });
    } catch (replyError) {
      logger.error('[discord] no se pudo enviar el aviso de error', replyError);
    }
  }
}

async function handleMessage(
  message: Message,
  config: Config,
  scryfall: ScryfallClient,
  images: ImageService,
  logger: Logger
): Promise<void> {
  if (message.author.bot || message.webhookId) return;

  const refs = extractRefs(message.content);
  if (refs.length === 0) return;

  const selected = refs.slice(0, config.maxCardsPerMessage);
  const omitted = refs.length - selected.length;

  logger.info(
    `[discord] mensaje recibido author=${message.author.id} canal=${message.channelId} ` +
      `guild=${message.guildId ?? 'dm'} refs=${refs.length} procesadas=${selected.length}`
  );
  logger.debug(`[discord] referencias: ${selected.map((ref) => ref.raw).join(' | ')}`);

  const resolution = await scryfall.resolveMany(selected);
  const duplicates = selected.length - resolution.cards.length - resolution.unresolved.length;
  if (duplicates > 0) {
    logger.info(`[discord] duplicados descartados=${duplicates} de ${selected.length} referencias`);
  }

  const downloaded: DownloadedCard[] = [];
  const unresolved: UnresolvedCard[] = [...resolution.unresolved];

  for (const resolved of resolution.cards) {
    try {
      const buffer = await images.download(resolved.imageUrl);
      downloaded.push({
        resolved,
        buffer,
        filename: filenameFromUrl(resolved.imageUrl)
      });
    } catch (error) {
      const imageError = error instanceof ImageError ? error : undefined;
      unresolved.push({
        ref: resolved.ref,
        reason: 'api_error',
        detail: imageError?.detail ?? imageError?.message ?? String(error)
      });
    }
  }

  if (downloaded.length === 0 && unresolved.length === 0 && omitted === 0) return;

  const attachments = await buildAttachments(downloaded, config);
  for (const attachment of attachments) {
    const size = attachment.dimensions ? `${attachment.dimensions} ` : '';
    logger.info(`[image] adjunto ${attachment.name} ${size}${attachment.bytes} bytes`);
  }

  const notes = buildReplyContent(unresolved, omitted, config.maxCardsPerMessage);
  const links = buildLinksLine(downloaded.map((item) => item.resolved));
  const text = [notes, links].filter(Boolean).join('\n').slice(0, 1900);

  if (attachments.length === 0) {
    if (text) {
      await message.reply({
        content: text,
        flags: MessageFlags.SuppressEmbeds,
        allowedMentions: { parse: [], repliedUser: false }
      });
    }
    return;
  }

  const sent = await message.reply({
    files: attachments.map((attachment) => attachment.file),
    allowedMentions: { parse: [], repliedUser: false }
  });

  if (text) {
    await sent.reply({
      content: text,
      flags: MessageFlags.SuppressEmbeds,
      allowedMentions: { parse: [], repliedUser: false }
    });
  }
}

async function buildAttachments(
  downloaded: DownloadedCard[],
  config: Config
): Promise<BuiltAttachment[]> {
  if (downloaded.length === 0) return [];

  if (downloaded.length === 1) {
    const only = downloaded[0];
    ensureAttachmentSize(only.buffer.length, config.maxAttachmentBytes);
    return [{
      file: new AttachmentBuilder(only.buffer, { name: only.filename }),
      name: only.filename,
      bytes: only.buffer.length,
      dimensions: await readDimensions(only.buffer)
    }];
  }

  const png = await composeRow(
    downloaded.map((item) => item.buffer),
    config.compositeGapPx
  );
  ensureAttachmentSize(png.length, config.maxAttachmentBytes);
  return [{
    file: new AttachmentBuilder(png, { name: 'cards.png' }),
    name: 'cards.png',
    bytes: png.length,
    dimensions: await readDimensions(png)
  }];
}

async function readDimensions(buffer: Buffer): Promise<string | undefined> {
  try {
    const { width, height } = await sharp(buffer).metadata();
    return width && height ? `${width}x${height}` : undefined;
  } catch {
    return undefined;
  }
}

function ensureAttachmentSize(size: number, limit: number): void {
  if (size > limit) {
    throw new Error(`La imagen supera el tamaño máximo permitido (${limit} bytes)`);
  }
}

function buildReplyContent(unresolved: UnresolvedCard[], omitted: number, maxCards: number): string {
  const parts: string[] = [];

  if (unresolved.length > 0) {
    const names = unresolved.map((item) => item.ref.raw).join(', ');
    parts.push(`No encontré: ${names}`);
  }

  if (unresolved.some((item) => item.reason === 'rate_limited')) {
    parts.push('Scryfall está limitando peticiones; inténtalo de nuevo en unos segundos.');
  }

  if (omitted > 0) {
    parts.push(`Procesé solo las primeras ${maxCards} referencias; ${omitted} quedaron fuera.`);
  }

  return parts.join('\n').slice(0, 1900);
}
