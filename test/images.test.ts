import test from 'node:test';
import assert from 'node:assert/strict';
import { filenameFromUrl, getCardImageUrl, ImageService, type HttpFetch } from '../src/images';
import type { ResolvedCard, ScryfallCard } from '../src/types';

function resolved(name: string, imageUrl: string, index = 0): ResolvedCard {
  return {
    ref: { raw: name, query: name.toLowerCase(), index },
    name,
    imageUrl
  };
}

test('usa el tamaño preferido cuando existe', () => {
  const card: ScryfallCard = {
    object: 'card',
    id: '1',
    name: 'Lightning Bolt',
    image_uris: {
      small: 'https://cards.scryfall.io/small/front/a.jpg',
      normal: 'https://cards.scryfall.io/normal/front/a.jpg'
    }
  };

  assert.equal(getCardImageUrl(card, 'normal'), card.image_uris?.normal);
});

test('cae a small si el tamaño preferido no existe', () => {
  const card: ScryfallCard = {
    object: 'card',
    id: '2',
    name: 'Lightning Bolt',
    image_uris: { small: 'https://cards.scryfall.io/small/front/a.jpg' }
  };

  assert.equal(getCardImageUrl(card, 'normal'), card.image_uris?.small);
});

test('usa la primera cara de una carta de doble cara', () => {
  const card: ScryfallCard = {
    object: 'card',
    id: '3',
    name: 'Delver of Secrets // Insectile Aberration',
    card_faces: [
      {
        name: 'Delver of Secrets',
        image_uris: { small: 'https://cards.scryfall.io/small/front/delver.jpg' }
      },
      {
        name: 'Insectile Aberration',
        image_uris: { small: 'https://cards.scryfall.io/small/back/insect.jpg' }
      }
    ]
  };

  assert.equal(getCardImageUrl(card, 'small'), 'https://cards.scryfall.io/small/front/delver.jpg');
});

test('devuelve undefined si no hay imagen disponible', () => {
  const card: ScryfallCard = { object: 'card', id: '4', name: 'Sin imagen', image_status: 'missing' };

  assert.equal(getCardImageUrl(card, 'small'), undefined);
});

test('descarga una URL una sola vez y reutiliza la caché', async () => {
  let calls = 0;
  const url = 'https://cards.scryfall.io/small/front/a.jpg';
  const httpFetch: HttpFetch = async () => {
    calls += 1;
    return new Response(Buffer.from('imagen'));
  };

  const service = new ImageService({ fetch: httpFetch });

  const [first, second] = await Promise.all([service.download(url), service.download(url)]);
  const third = await service.download(url);

  assert.equal(calls, 1);
  assert.equal(first.toString(), 'imagen');
  assert.equal(second.toString(), 'imagen');
  assert.equal(third.toString(), 'imagen');
});

test('downloadMany conserva el orden y deduce el nombre de archivo', async () => {
  const httpFetch: HttpFetch = async (url) =>
    new Response(Buffer.from(String(url)));

  const service = new ImageService({ fetch: httpFetch });
  const cards = [
    resolved('A', 'https://cards.scryfall.io/small/front/uno.jpg', 0),
    resolved('B', 'https://cards.scryfall.io/small/front/dos.png', 1)
  ];

  const downloaded = await service.downloadMany(cards);

  assert.deepEqual(downloaded.map((item) => item.resolved.name), ['A', 'B']);
  assert.deepEqual(downloaded.map((item) => item.buffer.toString()), [
    'https://cards.scryfall.io/small/front/uno.jpg',
    'https://cards.scryfall.io/small/front/dos.png'
  ]);
  assert.deepEqual(downloaded.map((item) => item.filename), ['uno.jpg', 'dos.png']);
});

test('filenameFromUrl tiene un fallback seguro', () => {
  assert.equal(filenameFromUrl('https://cards.scryfall.io/small/front/card.jpg?123'), 'card.jpg');
  assert.equal(filenameFromUrl('no-es-url'), 'card.jpg');
});

test('errores HTTP al descargar se reportan como ImageError', async () => {
  const service = new ImageService({
    fetch: async () => new Response('', { status: 503 })
  });

  await assert.rejects(
    () => service.download('https://cards.scryfall.io/small/front/a.jpg'),
    /HTTP 503/
  );
});
