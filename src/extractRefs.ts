import type { CardRef } from './types';

export function normalizeQuery(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function extractRefs(content: string, max: number = Number.POSITIVE_INFINITY): CardRef[] {
  const refs: CardRef[] = [];
  const pattern = /\[([^\[\]\r\n]+)\]/g;

  for (const match of content.matchAll(pattern)) {
    const raw = (match[1] ?? '').trim();
    if (!raw) continue;

    refs.push({
      raw,
      query: normalizeQuery(raw),
      index: match.index ?? refs.length
    });

    if (refs.length >= max) break;
  }

  return refs;
}
