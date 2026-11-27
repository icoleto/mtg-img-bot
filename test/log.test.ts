import test from 'node:test';
import assert from 'node:assert/strict';
import { createLogger } from '../src/log';

test('respeta LOG_LEVEL y apenas emite lo igual o superior', () => {
  const lines: string[] = [];
  const logger = createLogger('warn', {
    emit: (_level, line) => {
      lines.push(line);
    }
  });

  logger.debug('debug');
  logger.info('info');
  logger.warn('warn');
  logger.error('error');

  assert.equal(lines.length, 2);
  assert.match(lines[0], /\[WARN\] warn/);
  assert.match(lines[1], /\[ERROR\] error/);
});

test('redacta secretos aunque aparezcan en un error', () => {
  const lines: string[] = [];
  const logger = createLogger('error', {
    secrets: ['token-super-secreto'],
    emit: (_level, line) => {
      lines.push(line);
    }
  });

  logger.error('login fallido', new Error('token-super-secreto no válido'));

  assert.match(lines[0], /login fallido/);
  assert.match(lines[0], /\[REDACTED\]/);
  assert.doesNotMatch(lines[0], /token-super-secreto/);
});
