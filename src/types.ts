export interface CardRef {
  raw: string;
  query: string;
  index: number;
}

export interface ScryfallImageUris {
  small?: string;
  normal?: string;
  png?: string;
  [key: string]: string | undefined;
}

export interface ScryfallCardFace {
  name: string;
  image_uris?: ScryfallImageUris;
}

export interface ScryfallCard {
  object: string;
  id: string;
  name: string;
  image_status?: string;
  image_uris?: ScryfallImageUris;
  card_faces?: ScryfallCardFace[];
}

export type ResolutionReason = 'not_found' | 'no_image' | 'api_error' | 'rate_limited';

export interface ResolvedCard {
  ref: CardRef;
  name: string;
  imageUrl: string;
}

export interface UnresolvedCard {
  ref: CardRef;
  reason: ResolutionReason;
  detail?: string;
}

export interface CardResolution {
  cards: ResolvedCard[];
  unresolved: UnresolvedCard[];
}

export interface DownloadedCard {
  resolved: ResolvedCard;
  buffer: Buffer;
  filename: string;
}
