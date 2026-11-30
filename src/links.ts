import type { ResolvedCard } from './types';

const SEARCH_BASE = 'https://scryfall.com/search';
const CARD_BASE = 'https://scryfall.com/card';

function stripQuery(url: string): string {
  return url.split('?')[0] ?? url;
}

function encodeQuery(value: string): string {
  return encodeURIComponent(value).replaceAll('%20', '+').replaceAll('%3A', ':');
}

function exactNameClause(name: string): string {
  return `!"${name.replaceAll('"', '')}"`;
}

function printingClause(card: ResolvedCard): string {
  if (card.set && card.collectorNumber) {
    return `s:${card.set} cn:${card.collectorNumber}`;
  }
  return exactNameClause(card.name);
}

export function cardPageUrl(card: ResolvedCard): string {
  if (card.scryfallUrl) return stripQuery(card.scryfallUrl);

  if (card.set && card.collectorNumber) {
    return `${CARD_BASE}/${encodeURIComponent(card.set)}/${encodeURIComponent(card.collectorNumber)}`;
  }

  return `${SEARCH_BASE}?q=${encodeQuery(exactNameClause(card.name))}`;
}

export function allCardsSearchUrl(cards: ResolvedCard[]): string | undefined {
  const clauses = [...new Set(cards.map(printingClause))];
  if (clauses.length === 0) return undefined;

  return `${SEARCH_BASE}?q=${encodeQuery(clauses.join(' or '))}&order=color&unique=prints`;
}

function escapeLabel(name: string): string {
  return name
    .replaceAll('\\', '\\\\')
    .replaceAll('[', '\\[')
    .replaceAll(']', '\\]')
    .replaceAll('*', '\\*')
    .replaceAll('_', '\\_')
    .replaceAll('`', '\\`');
}

function escapeUrl(url: string): string {
  return url.replaceAll('(', '%28').replaceAll(')', '%29');
}

function linkedName(card: ResolvedCard): string {
  return `[${escapeLabel(card.name)}](${escapeUrl(cardPageUrl(card))})`;
}

export function buildLinksLine(cards: ResolvedCard[]): string {
  if (cards.length === 0) return '';

  const unique = [...new Map(cards.map((card) => [cardPageUrl(card), card])).values()];
  if (unique.length === 1) return linkedName(unique[0]);

  const searchUrl = allCardsSearchUrl(unique);
  const header = searchUrl ? `[All cards](${escapeUrl(searchUrl)}):` : 'All cards:';

  return [header, ...unique.map((card) => `- ${linkedName(card)}`)].join('\n');
}
