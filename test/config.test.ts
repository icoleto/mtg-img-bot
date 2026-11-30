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
  assert.equal(config.logLevel, 'info');
  assert.equal(config.host, '0.0.0.0');
  assert.equal(config.port, 3000);
});

test('valida CARD_IMAGE_SIZE', () => {
  assert.throws(
    () => loadConfig({ DISCORD_TOKEN: 'x', CARD_IMAGE_SIZE: 'huge' }),
    /small.*normal/
  );
  assert.equal(loadConfig({ DISCORD_TOKEN: 'x', CARD_IMAGE_SIZE: 'normal' }).cardImageSize, 'normal');
});

test('lee HOST y PORT del entorno inyectado', () => {
  const config = loadConfig({
    DISCORD_TOKEN: 'x',
    HOST: '127.0.0.1',
    PORT: '10000'
  });

  assert.equal(config.host, '127.0.0.1');
  assert.equal(config.port, 10000);
});

test('en Render usa el puerto inyectado y fuerza host 0.0.0.0', () => {
  const config = loadConfig({
    DISCORD_TOKEN: 'x',
    RENDER: 'true',
    PORT: '43210',
    HOST: 'mi-bot.onrender.com'
  });

  assert.equal(config.host, '0.0.0.0');
  assert.equal(config.port, 43210);
});

test('en Render sin PORT usa el puerto por defecto 10000', () => {
  const config = loadConfig({ DISCORD_TOKEN: 'x', RENDER: 'TRUE' });

  assert.equal(config.host, '0.0.0.0');
  assert.equal(config.port, 10000);
});

test('valida LOG_LEVEL', () => {
  assert.throws(
    () => loadConfig({ DISCORD_TOKEN: 'x', LOG_LEVEL: 'trace' }),
    /LOG_LEVEL/
  );
  assert.equal(loadConfig({ DISCORD_TOKEN: 'x', LOG_LEVEL: 'debug' }).logLevel, 'debug');
});

test('valida enteros positivos', () => {
  assert.throws(
    () => loadConfig({ DISCORD_TOKEN: 'x', MAX_CARDS_PER_MESSAGE: '0' }),
    /entero positivo/
  );
  assert.throws(
    () => loadConfig({ DISCORD_TOKEN: 'x', PORT: 'abc' }),
    /PORT debe ser un entero positivo/
  );
});
