import test from 'node:test';
import assert from 'node:assert/strict';
import { extractRefs, normalizeQuery } from '../src/extractRefs';

test('extrae una única referencia y conserva el orden', () => {
  const refs = extractRefs('Creo que [lightning bolt] es buena.');

  assert.equal(refs.length, 1);
  assert.equal(refs[0].raw, 'lightning bolt');
  assert.equal(refs[0].query, 'lightning bolt');
});

test('extrae varias referencias en orden', () => {
  const refs = extractRefs('Mi combo: [black lotus] + [ancestral recall] + [time walk].');

  assert.deepEqual(
    refs.map((ref) => ref.raw),
    ['black lotus', 'ancestral recall', 'time walk']
  );
  assert.deepEqual(
    refs.map((ref) => ref.index),
    [10, 26, 47]
  );
});

test('respeta referencias repetidas', () => {
  const refs = extractRefs('[lightning bolt] [lightning bolt] [lightning bolt]');

  assert.equal(refs.length, 3);
  assert.deepEqual(
    refs.map((ref) => ref.raw),
    ['lightning bolt', 'lightning bolt', 'lightning bolt']
  );
});

test('no extrae nada de un mensaje sin corchetes', () => {
  assert.deepEqual(extractRefs('Hola, ¿qué tal?'), []);
});

test('ignora corchetes vacíos y normaliza espacios y mayúsculas', () => {
  const refs = extractRefs('[] [  Jace   Beleren  ]');

  assert.equal(refs.length, 1);
  assert.equal(refs[0].raw, 'Jace   Beleren');
  assert.equal(refs[0].query, 'jace beleren');
  assert.equal(normalizeQuery("  Smuggler's   COPTER  "), "smuggler's copter");
});

test('limita el número de referencias', () => {
  const refs = extractRefs('[a] [b] [c] [d]', 2);

  assert.deepEqual(
    refs.map((ref) => ref.raw),
    ['a', 'b']
  );
});

test('acepta corchetes dobles como una sola referencia', () => {
  const refs = extractRefs('[[lightning bolt]]');

  assert.deepEqual(
    refs.map((ref) => ref.raw),
    ['lightning bolt']
  );
});
