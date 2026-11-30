export type ImageSize = 'small' | 'normal';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Config {
  token: string;
  scryfallUserAgent: string;
  cardImageSize: ImageSize;
  maxCardsPerMessage: number;
  cacheTtlMs: number;
  cacheMaxEntries: number;
  compositeGapPx: number;
  maxAttachmentBytes: number;
  logLevel: LogLevel;
  host: string;
  port: number;
}

function readString(env: NodeJS.ProcessEnv, name: string, fallback: string): string {
  const value = env[name]?.trim();
  return value === undefined || value === '' ? fallback : value;
}

function readInt(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name]?.trim();
  if (raw === undefined || raw === '') return fallback;

  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} debe ser un entero positivo; se recibió "${raw}"`);
  }
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const token = env.DISCORD_TOKEN?.trim();
  if (!token) {
    throw new Error(
      'Falta DISCORD_TOKEN. Configúralo como variable de entorno o, en local, copia .env.example a .env y rellénalo.'
    );
  }

  const isRender = env.RENDER?.trim().toLowerCase() === 'true';
  const rawImageSize = readString(env, 'CARD_IMAGE_SIZE', 'small');
  if (rawImageSize !== 'small' && rawImageSize !== 'normal') {
    throw new Error('CARD_IMAGE_SIZE debe ser "small" o "normal"');
  }

  const rawLogLevel = readString(env, 'LOG_LEVEL', 'info');
  if (rawLogLevel !== 'debug' && rawLogLevel !== 'info' && rawLogLevel !== 'warn' && rawLogLevel !== 'error') {
    throw new Error('LOG_LEVEL debe ser debug, info, warn o error');
  }

  return {
    token,
    scryfallUserAgent: readString(env, 'SCRYFALL_USER_AGENT', 'MTGImgBot/1.0'),
    cardImageSize: rawImageSize,
    maxCardsPerMessage: readInt(env, 'MAX_CARDS_PER_MESSAGE', 10),
    cacheTtlMs: readInt(env, 'CACHE_TTL_MS', 86_400_000),
    cacheMaxEntries: readInt(env, 'CACHE_MAX_ENTRIES', 500),
    compositeGapPx: readInt(env, 'COMPOSITE_GAP_PX', 8),
    maxAttachmentBytes: readInt(env, 'MAX_ATTACHMENT_BYTES', 18_874_368),
    logLevel: rawLogLevel,
    host: isRender ? '0.0.0.0' : readString(env, 'HOST', '0.0.0.0'),
    port: readInt(env, 'PORT', isRender ? 10000 : 3000)
  };
}
