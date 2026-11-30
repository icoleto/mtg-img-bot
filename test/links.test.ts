import test from 'node:test';
import assert from 'node:assert/strict';
import { allCardsSearchUrl, buildLinksLine, cardPageUrl } from '../src/links';
import type { ResolvedCard } from '../src/types';

function card(name: string, set?: string, collectorNumber?: string, scryfallUrl?: string): ResolvedCard {
  return {
    ref: { raw: name, query: name.toLowerCase(), index: 0 },
    name,
    imageUrl: 'https://cards.scryfall.io/small/front/a.jpg',
    set,
    collectorNumber,
    scryfallUrl
  };
}

test('una carta usa la URL canónica de Scryfall sin UTM', () => {
  const resolved = card(
    'Black Lotus',
    'vma',
    '4',
    'https://scryfall.com/card/vma/4/black-lotus?utm_source=api'
  );

  assert.equal(cardPageUrl(resolved), 'https://scryfall.com/card/vma/4/black-lotus');
});

test('una sola carta muestra solo su nombre como hipervínculo', () => {
  const resolved = card('Black Lotus', 'vma', '4', 'https://scryfall.com/card/vma/4/black-lotus');

  assert.equal(buildLinksLine([resolved]), '[Black Lotus](https://scryfall.com/card/vma/4/black-lotus)');
});

test('sin scryfall_uri se construye desde set y número de coleccionista', () => {
  assert.equal(cardPageUrl(card('Black Lotus', 'vma', '4')), 'https://scryfall.com/card/vma/4');
});

test('sin set ni número se busca por nombre exacto', () => {
  assert.equal(
    cardPageUrl(card('Black "Lotus"')),
    'https://scryfall.com/search?q=!%22Black+Lotus%22'
  );
});

test('varias cartas generan la búsqueda con or, order=color y unique=prints', () => {
  const cards = [
    card('A', 'dft', '209'),
    card('B', 'fin', '96'),
    card('C', 'big', '4'),
    card('D', 'usg', '149'),
    card('E', 'ncc', '372')
  ];

  assert.equal(
    allCardsSearchUrl(cards),
    'https://scryfall.com/search?q=s:dft+cn:209+or+s:fin+cn:96+or+s:big+cn:4+or+s:usg+cn:149+or+s:ncc+cn:372&order=color&unique=prints'
  );
});

test('las impresiones repetidas se deduplican en la búsqueda', () => {
  const cards = [
    card('A', 'dft', '209'),
    card('A', 'dft', '209'),
    card('B', 'fin', '96')
  ];

  assert.equal(
    allCardsSearchUrl(cards),
    'https://scryfall.com/search?q=s:dft+cn:209+or+s:fin+cn:96&order=color&unique=prints'
  );
});

test('si falta set o número se usa el nombre exacto en la búsqueda', () => {
  const cards = [card('Lightning Bolt'), card('Black Lotus', 'vma', '4')];

  assert.equal(
    allCardsSearchUrl(cards),
    'https://scryfall.com/search?q=!%22Lightning+Bolt%22+or+s:vma+cn:4&order=color&unique=prints'
  );
});

test('varias cartas enlazan All cards al listado y cada nombre a su carta', () => {
  const cards = [
    card('Black Lotus', 'vma', '4', 'https://scryfall.com/card/vma/4/black-lotus'),
    card('Ancestral Recall', 'vma', '1', 'https://scryfall.com/card/vma/1/ancestral-recall'),
    card('Time Walk', 'vma', '2', 'https://scryfall.com/card/vma/2/time-walk')
  ];

  assert.equal(
    buildLinksLine(cards),
    [
      '[All cards](https://scryfall.com/search?q=s:vma+cn:4+or+s:vma+cn:1+or+s:vma+cn:2&order=color&unique=prints):',
      '- [Black Lotus](https://scryfall.com/card/vma/4/black-lotus)',
      '- [Ancestral Recall](https://scryfall.com/card/vma/1/ancestral-recall)',
      '- [Time Walk](https://scryfall.com/card/vma/2/time-walk)'
    ].join('\n')
  );
});

test('el listado elimina impresiones repetidas', () => {
  const lotus = card('Black Lotus', 'vma', '4', 'https://scryfall.com/card/vma/4/black-lotus');

  assert.equal(
    buildLinksLine([lotus, lotus]),
    '[Black Lotus](https://scryfall.com/card/vma/4/black-lotus)'
  );
});

test('el listado mantiene impresiones distintas del mismo nombre', () => {
  const cards = [
    card('Daze', 'dtz', '20', 'https://scryfall.com/card/dtz/20/daze'),
    card('Daze', 'exo', '28', 'https://scryfall.com/card/exo/28/daze')
  ];

  assert.equal(
    buildLinksLine(cards),
    [
      '[All cards](https://scryfall.com/search?q=s:dtz+cn:20+or+s:exo+cn:28&order=color&unique=prints):',
      '- [Daze](https://scryfall.com/card/dtz/20/daze)',
      '- [Daze](https://scryfall.com/card/exo/28/daze)'
    ].join('\n')
  );
});

test('se escapan caracteres de Markdown en nombres y URLs', () => {
  const cards = [card('Card [Test] _x_', 'set', '1'), card('Card (Test)', 'set', '2')];

  assert.equal(
    buildLinksLine(cards),
    [
      '[All cards](https://scryfall.com/search?q=s:set+cn:1+or+s:set+cn:2&order=color&unique=prints):',
      '- [Card \\[Test\\] \\_x\\_](https://scryfall.com/card/set/1)',
      '- [Card (Test)](https://scryfall.com/card/set/2)'
    ].join('\n')
  );
});

test('sin cartas no hay enlaces', () => {
  assert.equal(allCardsSearchUrl([]), undefined);
  assert.equal(buildLinksLine([]), '');
});
