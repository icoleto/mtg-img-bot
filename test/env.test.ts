import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadEnvFile } from '../src/env';

const KEYS = ['MTG_IMG_BOT_TEST_A', 'MTG_IMG_BOT_TEST_B', 'MTG_IMG_BOT_TEST_C'] as const;

function clearKeys(): void {
  for (const key of KEYS) delete process.env[key];
}

function withEnvFile(contents: string, run: (filePath: string) => void): void {
  const directory = mkdtempSync(join(tmpdir(), 'mtg-img-bot-env-'));
  const filePath = join(directory, '.env');
  writeFileSync(filePath, contents);

  try {
    run(filePath);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test('si no existe .env no cambia nada', (t) => {
  t.after(clearKeys);
  clearKeys();

  const missing = join(tmpdir(), `mtg-img-bot-no-env-${Date.now()}`);

  assert.equal(loadEnvFile(missing), false);
  assert.equal(process.env[KEYS[0]], undefined);
});

test('carga .env, ignora comentarios y respeta variables inyectadas', (t) => {
  t.after(clearKeys);
  clearKeys();
  process.env[KEYS[1]] = 'inyectado';

  withEnvFile(
    [
      '# comentario',
      '',
      `${KEYS[0]}=valor`,
      `${KEYS[1]}=del-archivo`,
      `export ${KEYS[2]}="con espacios" # nota`,
      `${KEYS[2]}=no-deberia-cambiar`
    ].join('\n'),
    (filePath) => {
      assert.equal(loadEnvFile(filePath), true);
      assert.equal(process.env[KEYS[0]], 'valor');
      assert.equal(process.env[KEYS[1]], 'inyectado');
      assert.equal(process.env[KEYS[2]], 'con espacios');
    }
  );
});

test('admite CRLF, espacios alrededor de = y comillas simples', (t) => {
  t.after(clearKeys);
  clearKeys();

  withEnvFile(`${KEYS[0]} = valorCRLF \r\n${KEYS[1]}='otro valor'\r\n`, (filePath) => {
    assert.equal(loadEnvFile(filePath), true);
    assert.equal(process.env[KEYS[0]], 'valorCRLF');
    assert.equal(process.env[KEYS[1]], 'otro valor');
  });
});
