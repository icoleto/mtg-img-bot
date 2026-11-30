import test from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { startHttpServer, stopHttpServer } from '../src/http';
import { createLogger } from '../src/log';

function setup() {
  const lines: string[] = [];
  const logger = createLogger('info', {
    emit: (_level, line) => {
      lines.push(line);
    }
  });
  return { lines, logger };
}

test('GET /health responde 200 con status ok y se loguea', async () => {
  const { lines, logger } = setup();
  const server = await startHttpServer({ host: '127.0.0.1', port: 0, logger });

  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No se obtuvo el puerto efímero');

    const response = await fetch(`http://127.0.0.1:${address.port}/health`);

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { status: 'ok' });
    assert.match(lines.join('\n'), /\[http\] GET \/health 200 \d+ms/);
  } finally {
    await stopHttpServer(server);
  }
});

test('HEAD /health responde 200 sin cuerpo', async () => {
  const { lines, logger } = setup();
  const server = await startHttpServer({ host: '127.0.0.1', port: 0, logger });

  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No se obtuvo el puerto efímero');

    const response = await fetch(`http://127.0.0.1:${address.port}/health`, { method: 'HEAD' });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(await response.text(), '');
    assert.match(lines.join('\n'), /\[http\] HEAD \/health 200 \d+ms/);
  } finally {
    await stopHttpServer(server);
  }
});

test('/health/ se considera healthcheck', async () => {
  const { lines, logger } = setup();
  const server = await startHttpServer({ host: '127.0.0.1', port: 0, logger });

  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No se obtuvo el puerto efímero');

    const response = await fetch(`http://127.0.0.1:${address.port}/health/`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
    assert.match(lines.join('\n'), /\[http\] GET \/health 200 \d+ms/);
  } finally {
    await stopHttpServer(server);
  }
});

test('una petición con target absoluto también resuelve /health', async () => {
  const { lines, logger } = setup();
  const server = await startHttpServer({ host: '127.0.0.1', port: 0, logger });

  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No se obtuvo el puerto efímero');

    const status = await new Promise<number | undefined>((resolve, reject) => {
      const req = httpRequest(
        {
          host: '127.0.0.1',
          port: address.port,
          path: `http://127.0.0.1:${address.port}/health`,
          method: 'GET'
        },
        (response) => {
          response.resume();
          response.on('end', () => resolve(response.statusCode));
        }
      );
      req.on('error', reject);
      req.end();
    });

    assert.equal(status, 200);
    assert.match(lines.join('\n'), /\[http\] GET \/health 200 \d+ms/);
  } finally {
    await stopHttpServer(server);
  }
});

test('una ruta desconocida responde 404 y también se loguea', async () => {
  const { lines, logger } = setup();
  const server = await startHttpServer({ host: '127.0.0.1', port: 0, logger });

  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No se obtuvo el puerto efímero');

    const response = await fetch(`http://127.0.0.1:${address.port}/otro`);

    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'not_found' });
    assert.match(lines.join('\n'), /\[http\] GET \/otro 404 \d+ms/);
  } finally {
    await stopHttpServer(server);
  }
});

test('POST /health no se considera healthcheck', async () => {
  const { lines, logger } = setup();
  const server = await startHttpServer({ host: '127.0.0.1', port: 0, logger });

  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No se obtuvo el puerto efímero');

    const response = await fetch(`http://127.0.0.1:${address.port}/health`, { method: 'POST' });

    assert.equal(response.status, 404);
    assert.match(lines.join('\n'), /\[http\] POST \/health 404 \d+ms/);
  } finally {
    await stopHttpServer(server);
  }
});

test('la querystring no aparece en la ruta logueada', async () => {
  const { lines, logger } = setup();
  const server = await startHttpServer({ host: '127.0.0.1', port: 0, logger });

  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No se obtuvo el puerto efímero');

    const response = await fetch(`http://127.0.0.1:${address.port}/health?token=secreto`);

    assert.equal(response.status, 200);
    assert.match(lines.join('\n'), /\[http\] GET \/health 200 \d+ms/);
    assert.doesNotMatch(lines.join('\n'), /token=secreto/);
  } finally {
    await stopHttpServer(server);
  }
});
