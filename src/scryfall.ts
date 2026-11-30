import type { ImageSize } from './config';
import { normalizeQuery } from './extractRefs';
import { getCardImageUrl, type HttpFetch } from './images';
import type {
  CardRef,
  CardResolution,
  ResolutionReason,
  ResolvedCard,
  ScryfallCard,
  UnresolvedCard
} from './types';

interface LookupResult {
  card: ScryfallCard | null;
  detail?: string;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface ScryfallClientOptions {
  userAgent?: string;
  minIntervalMs?: number;
  ttlMs?: number;
  maxEntries?: number;
  timeoutMs?: number;
  fetch?: HttpFetch;
  delay?: (ms: number) => Promise<void>;
  now?: () => number;
}

export class ScryfallError extends Error {
  constructor(
    public readonly reason: ResolutionReason,
    message: string,
    public readonly detail?: string
  ) {
    super(message);
    this.name = 'ScryfallError';
  }
}

const API_URL = 'https://api.scryfall.com/cards/named';

function cardIdentity(card: ScryfallCard): string {
  if (card.id) return `id:${card.id}`;
  if (card.set && card.collector_number) {
    return `print:${normalizeQuery(card.set)}:${normalizeQuery(card.collector_number)}`;
  }
  return `name:${normalizeQuery(card.name)}`;
}

export class ScryfallClient {
  private readonly httpFetch: HttpFetch;
  private readonly userAgent: string;
  private readonly minIntervalMs: number;
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly timeoutMs: number;
  private readonly delay: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly cache = new Map<string, CacheEntry<LookupResult>>();
  private readonly inFlight = new Map<string, Promise<LookupResult>>();
  private queue: Promise<void> = Promise.resolve();
  private lastRequestAt = 0;

  constructor(
    private readonly imageSize: ImageSize,
    options: ScryfallClientOptions = {}
  ) {
    this.httpFetch = options.fetch ?? ((url, init) => fetch(url, init));
    this.userAgent = options.userAgent ?? 'MTGImgBot/1.0';
    this.minIntervalMs = options.minIntervalMs ?? 500;
    this.ttlMs = options.ttlMs ?? 86_400_000;
    this.maxEntries = options.maxEntries ?? 500;
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.delay = options.delay ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.now = options.now ?? Date.now;
  }

  async resolveMany(refs: CardRef[]): Promise<CardResolution> {
    const cards: ResolvedCard[] = [];
    const unresolved: UnresolvedCard[] = [];
    const seenCards = new Set<string>();
    const seenUnresolved = new Set<string>();

    const addUnresolved = (ref: CardRef, reason: ResolutionReason, detail: string): void => {
      const key = normalizeQuery(ref.query);
      if (seenUnresolved.has(key)) return;
      seenUnresolved.add(key);
      unresolved.push({ ref, reason, detail });
    };

    for (const ref of refs) {
      try {
        const result = await this.getCard(ref.query);

        if (!result.card) {
          addUnresolved(ref, 'not_found', result.detail ?? 'Scryfall no encontró esa carta');
          continue;
        }

        const imageUrl = getCardImageUrl(result.card, this.imageSize);
        if (!imageUrl) {
          addUnresolved(ref, 'no_image', `${result.card.name} no tiene imagen disponible`);
          continue;
        }

        const identity = cardIdentity(result.card);
        if (seenCards.has(identity)) continue;
        seenCards.add(identity);

        cards.push({
          ref,
          name: result.card.name,
          imageUrl,
          set: result.card.set,
          collectorNumber: result.card.collector_number,
          scryfallUrl: result.card.scryfall_uri
        });
      } catch (error) {
        const scryfallError = error instanceof ScryfallError
          ? error
          : new ScryfallError('api_error', 'Error inesperado al consultar Scryfall', String(error));

        addUnresolved(ref, scryfallError.reason, scryfallError.detail ?? scryfallError.message);
      }
    }

    return { cards, unresolved };
  }

  async getCard(rawName: string): Promise<LookupResult> {
    const key = rawName.trim().toLowerCase().replace(/\s+/g, ' ');
    const cached = this.readCache(key);
    if (cached) return cached;

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const request = this.fetchCard(key)
      .then((result) => {
        this.writeCache(key, result);
        return result;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, request);
    return request;
  }

  private async fetchCard(name: string): Promise<LookupResult> {
    const url = new URL(API_URL);
    url.searchParams.set('fuzzy', name);

    await this.waitForSlot();

    let response: Response;
    try {
      response = await this.httpFetch(url, {
        headers: {
          'User-Agent': this.userAgent,
          Accept: 'application/json;q=0.9,*/*;q=0.8'
        },
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error) {
      throw new ScryfallError('api_error', 'No se pudo conectar con Scryfall', String(error));
    }

    if (response.status === 429) {
      throw new ScryfallError(
        'rate_limited',
        'Scryfall ha limitado las peticiones; inténtalo de nuevo en unos segundos'
      );
    }

    if (response.status === 404) {
      const detail = await this.readErrorDetail(response, 'Scryfall no encontró esa carta');
      return { card: null, detail };
    }

    if (!response.ok) {
      const detail = await this.readErrorDetail(response, `HTTP ${response.status}`);
      throw new ScryfallError('api_error', 'Error de la API de Scryfall', detail);
    }

    try {
      const body = (await response.json()) as ScryfallCard;
      if (!body || body.object !== 'card' || !body.name) {
        throw new Error('respuesta inesperada');
      }
      return { card: body };
    } catch (error) {
      throw new ScryfallError('api_error', 'Scryfall devolvió una respuesta inesperada', String(error));
    }
  }

  private async readErrorDetail(response: Response, fallback: string): Promise<string> {
    try {
      const body = (await response.json()) as { details?: string };
      return body.details ?? fallback;
    } catch {
      return fallback;
    }
  }

  private async waitForSlot(): Promise<void> {
    const slot = this.queue.then(async () => {
      const wait = Math.max(0, this.minIntervalMs - (this.now() - this.lastRequestAt));
      if (wait > 0) await this.delay(wait);
      this.lastRequestAt = this.now();
    });

    this.queue = slot.catch(() => undefined);
    await slot;
  }

  private readCache(key: string): LookupResult | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;

    if (entry.expiresAt <= this.now()) {
      this.cache.delete(key);
      return undefined;
    }

    return entry.value;
  }

  private writeCache(key: string, result: LookupResult): void {
    this.cache.delete(key);
    this.cache.set(key, { value: result, expiresAt: this.now() + this.ttlMs });

    while (this.cache.size > this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
  }
}
