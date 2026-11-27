import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config';

test('exige DISCORD_TOKEN', () => {
  assert.throws(() => loadConfig({}), /DISCORD_TOKEN/);
});

test('aplica valores por defecto razonables', () => {
  const config = loadConfig({ DISCORD_TOKEN: 'token-de-prueba' });

  assert.equal(config.token, 'token-de-prueba');
  assert.equal(config.cardImageSize, 'small');
  assert.equal(config.maxCardsPerMessage, 10);
  assert.equal(config.cacheTtlMs, 86_400_000);
  assert.equal(config.cacheMaxEntries, 500);
  assert.equal(config.compositeGapPx, 8);
  assert.equal(config.maxAttachmentBytes, 18_874_368);
});

test('valida CARD_IMAGE_SIZE', () => {
  assert.throws(
    () => loadConfig({ DISCORD_TOKEN: 'x', CARD_IMAGE_SIZE: 'huge' }),
    /small.*normal/
  );
  assert.equal(loadConfig({ DISCORD_TOKEN: 'x', CARD_IMAGE_SIZE: 'normal' }).cardImageSize, 'normal');
});

test('valida enteros positivos', () => {
  assert.throws(
    () => loadConfig({ DISCORD_TOKEN: 'x', MAX_CARDS_PER_MESSAGE: '0' }),
    /entero positivo/
  );
});
