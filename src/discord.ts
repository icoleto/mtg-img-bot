import { AttachmentBuilder, Client, GatewayIntentBits, type Message } from 'discord.js';
import type { Config } from './config';
import { composeRow } from './compose';
import { extractRefs } from './extractRefs';
import { filenameFromUrl, ImageService, ImageError } from './images';
import { ScryfallClient } from './scryfall';
import type { DownloadedCard, UnresolvedCard } from './types';

export function createDiscordClient(config: Config): Client {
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
    void handleMessageSafely(message, config, scryfall, images);
  });

  return client;
}

async function handleMessageSafely(
  message: Message,
  config: Config,
  scryfall: ScryfallClient,
  images: ImageService
): Promise<void> {
  try {
    await handleMessage(message, config, scryfall, images);
  } catch (error) {
    console.error('[discord] error al gestionar mensaje:', error);
    try {
      await message.reply({
        content: 'No pude procesar esa solicitud. Inténtalo de nuevo.',
        allowedMentions: { parse: [], repliedUser: false }
      });
    } catch (replyError) {
      console.error('[discord] no se pudo enviar el aviso de error:', replyError);
    }
  }
}

async function handleMessage(
  message: Message,
  config: Config,
  scryfall: ScryfallClient,
  images: ImageService
): Promise<void> {
  if (message.author.bot || message.webhookId) return;

  const refs = extractRefs(message.content);
  if (refs.length === 0) return;

  const selected = refs.slice(0, config.maxCardsPerMessage);
  const omitted = refs.length - selected.length;
  const resolution = await scryfall.resolveMany(selected);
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

  const files = await buildAttachments(downloaded, config);
  const content = buildReplyContent(unresolved, omitted, config.maxCardsPerMessage);

  await message.reply({
    content: content || undefined,
    files,
    allowedMentions: { parse: [], repliedUser: false }
  });
}

async function buildAttachments(downloaded: DownloadedCard[], config: Config): Promise<AttachmentBuilder[]> {
  if (downloaded.length === 0) return [];

  if (downloaded.length === 1) {
    const only = downloaded[0];
    ensureAttachmentSize(only.buffer.length, config.maxAttachmentBytes);
    return [new AttachmentBuilder(only.buffer, { name: only.filename })];
  }

  const png = await composeRow(
    downloaded.map((item) => item.buffer),
    config.compositeGapPx
  );
  ensureAttachmentSize(png.length, config.maxAttachmentBytes);
  return [new AttachmentBuilder(png, { name: 'cards.png' })];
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
