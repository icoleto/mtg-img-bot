import type { ImageSize } from './config';
import type { DownloadedCard, ResolvedCard, ScryfallCard, ScryfallImageUris } from './types';

export type HttpFetch = (url: string | URL, init?: RequestInit) => Promise<Response>;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface ImageServiceOptions {
  fetch?: HttpFetch;
  userAgent?: string;
  ttlMs?: number;
  maxEntries?: number;
  timeoutMs?: number;
  now?: () => number;
}

export class ImageError extends Error {
  constructor(message: string, public readonly detail?: string) {
    super(message);
    this.name = 'ImageError';
  }
}

const CANDIDATE_KEYS = ['small', 'normal', 'png'] as const;

export function getCardImageUrl(card: ScryfallCard, preferred: ImageSize): string | undefined {
  const candidates: Array<ScryfallImageUris | undefined> = [
    card.image_uris,
    ...(card.card_faces ?? []).map((face) => face.image_uris)
  ];

  const keys: string[] = [preferred, ...CANDIDATE_KEYS.filter((key) => key !== preferred)];

  for (const uris of candidates) {
    if (!uris) continue;
    for (const key of keys) {
      const url = uris[key];
      if (url) return url;
    }
  }

  return undefined;
}

export function filenameFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const candidate = pathname.split('/').pop() ?? '';
    return /\.(png|jpe?g|webp)$/i.test(candidate) ? candidate : 'card.jpg';
  } catch {
    return 'card.jpg';
  }
}

export class ImageService {
  private readonly httpFetch: HttpFetch;
  private readonly userAgent: string;
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly timeoutMs: number;
  private readonly now: () => number;
  private readonly cache = new Map<string, CacheEntry<Buffer>>();
  private readonly inFlight = new Map<string, Promise<Buffer>>();

  constructor(options: ImageServiceOptions = {}) {
    this.httpFetch = options.fetch ?? ((url, init) => fetch(url, init));
    this.userAgent = options.userAgent ?? 'MTGImgBot/1.0';
    this.ttlMs = options.ttlMs ?? 86_400_000;
    this.maxEntries = options.maxEntries ?? 500;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.now = options.now ?? Date.now;
  }

  async download(url: string): Promise<Buffer> {
    const cached = this.readCache(url);
    if (cached) return cached;

    const pending = this.inFlight.get(url);
    if (pending) return pending;

    const request = this.fetchBuffer(url)
      .then((buffer) => {
        this.writeCache(url, buffer);
        return buffer;
      })
      .finally(() => {
        this.inFlight.delete(url);
      });

    this.inFlight.set(url, request);
    return request;
  }

  async downloadMany(cards: ResolvedCard[]): Promise<DownloadedCard[]> {
    const downloaded: DownloadedCard[] = [];

    for (const resolved of cards) {
      const buffer = await this.download(resolved.imageUrl);
      downloaded.push({
        resolved,
        buffer,
        filename: filenameFromUrl(resolved.imageUrl)
      });
    }

    return downloaded;
  }

  private async fetchBuffer(url: string): Promise<Buffer> {
    let response: Response;
    try {
      response = await this.httpFetch(url, {
        headers: { 'User-Agent': this.userAgent },
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error) {
      throw new ImageError('No se pudo descargar la imagen de Scryfall', String(error));
    }

    if (!response.ok) {
      throw new ImageError(`Scryfall devolvió HTTP ${response.status} al descargar la imagen`);
    }

    try {
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      throw new ImageError('No se pudo leer la imagen descargada', String(error));
    }
  }

  private readCache(url: string): Buffer | undefined {
    const entry = this.cache.get(url);
    if (!entry) return undefined;

    if (entry.expiresAt <= this.now()) {
      this.cache.delete(url);
      return undefined;
    }

    return entry.value;
  }

  private writeCache(url: string, buffer: Buffer): void {
    this.cache.delete(url);
    this.cache.set(url, { value: buffer, expiresAt: this.now() + this.ttlMs });

    while (this.cache.size > this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
  }
}
