import test from 'node:test';
import assert from 'node:assert/strict';
import { ScryfallClient, ScryfallError } from '../src/scryfall';
import type { HttpFetch } from '../src/images';
import type { CardRef } from '../src/types';

function ref(name: string, index = 0): CardRef {
  return { raw: name, query: name.toLowerCase(), index };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

const fakeCard = {
  object: 'card',
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Jace Beleren',
  set: 'vma',
  collector_number: '4',
  scryfall_uri: 'https://scryfall.com/card/vma/4/jace-beleren?utm_source=api',
  image_uris: { small: 'https://cards.scryfall.io/small/front/a/b/card.jpg' }
};

test('consulta /cards/named con fuzzy y cabeceras obligatorias', async () => {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const httpFetch: HttpFetch = async (url, init) => {
    calls.push({
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>
    });
    return jsonResponse(fakeCard);
  };

  const client = new ScryfallClient('small', {
    fetch: httpFetch,
    minIntervalMs: 0,
    userAgent: 'MTGImgBotTest/1.0'
  });

  const result = await client.resolveMany([ref('jac bele')]);

  assert.equal(result.cards.length, 1);
  assert.equal(result.cards[0].name, 'Jace Beleren');
  assert.equal(result.cards[0].set, 'vma');
  assert.equal(result.cards[0].collectorNumber, '4');
  assert.equal(result.cards[0].scryfallUrl, 'https://scryfall.com/card/vma/4/jace-beleren?utm_source=api');
  assert.equal(new URL(calls[0].url).pathname, '/cards/named');
  assert.equal(new URL(calls[0].url).searchParams.get('fuzzy'), 'jac bele');
  assert.equal(calls[0].headers['User-Agent'], 'MTGImgBotTest/1.0');
  assert.match(calls[0].headers.Accept ?? '', /application\/json/);
});

test('404 se convierte en no encontrado con el detalle de Scryfall', async () => {
  const client = new ScryfallClient('small', {
    minIntervalMs: 0,
    fetch: async () => jsonResponse({ details: 'no cards matched' }, 404)
  });

  const result = await client.resolveMany([ref('cartafalsa')]);

  assert.equal(result.cards.length, 0);
  assert.equal(result.unresolved.length, 1);
  assert.equal(result.unresolved[0].reason, 'not_found');
  assert.equal(result.unresolved[0].detail, 'no cards matched');
});

test('429 se marca como rate_limited y no se reintenta', async () => {
  let calls = 0;
  const client = new ScryfallClient('small', {
    minIntervalMs: 0,
    fetch: async () => {
      calls += 1;
      return new Response('', { status: 429 });
    }
  });

  const result = await client.resolveMany([ref('lightning bolt')]);

  assert.equal(calls, 1);
  assert.equal(result.unresolved[0].reason, 'rate_limited');
});

test('cache y peticiones en vuelo deduplican nombres equivalentes', async () => {
  let calls = 0;
  const client = new ScryfallClient('small', {
    minIntervalMs: 0,
    fetch: async () => {
      calls += 1;
      return jsonResponse(fakeCard);
    }
  });

  await Promise.all([
    client.getCard('Lightning Bolt'),
    client.getCard('  LIGHTNING   BOLT  ')
  ]);
  await client.getCard('lightning bolt');

  assert.equal(calls, 1);
});

test('respeta 500 ms entre llamadas a /cards/named', async () => {
  const delays: number[] = [];
  let calls = 0;

  const client = new ScryfallClient('small', {
    now: () => 1000,
    delay: async (ms) => {
      delays.push(ms);
    },
    fetch: async () => {
      calls += 1;
      return jsonResponse(fakeCard);
    }
  });

  await client.getCard('a');
  await client.getCard('b');
  await client.getCard('c');

  assert.equal(calls, 3);
  assert.deepEqual(delays, [500, 500]);
});

test('una carta sin imagen se marca como no_image', async () => {
  const client = new ScryfallClient('small', {
    minIntervalMs: 0,
    fetch: async () => jsonResponse({ ...fakeCard, name: 'Sin imagen', image_uris: undefined })
  });

  const result = await client.resolveMany([ref('sin imagen')]);

  assert.equal(result.unresolved[0].reason, 'no_image');
  assert.match(result.unresolved[0].detail ?? '', /no tiene imagen/);
});

test('errores inesperados se encapsulan como api_error', async () => {
  const client = new ScryfallClient('small', {
    minIntervalMs: 0,
    fetch: async () => {
      throw new Error('red caída');
    }
  });

  const result = await client.resolveMany([ref('jace')]);

  assert.equal(result.unresolved[0].reason, 'api_error');
  assert.match(result.unresolved[0].detail ?? '', /red caída/);
  assert.throws(
    () => {
      throw new ScryfallError('rate_limited', 'demo');
    },
    (error: unknown) => error instanceof ScryfallError && error.reason === 'rate_limited'
  );
});
