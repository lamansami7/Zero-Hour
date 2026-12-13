import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enemyShotInterval,
  isInRange,
  moveSpeed,
  normalizeBindings,
  normalizeCheckpoint,
  recoverStamina,
  resolveDamage,
  waveSize,
} from './game-rules.js';

test('movement is normalized across stance and sprint choices', () => {
  assert.equal(moveSpeed(), 5.2);
  assert.equal(moveSpeed({ sprinting: true }), 8.5);
  assert.equal(moveSpeed({ crouching: true, sprinting: true }), 2.3);
});

test('stamina drains and recovers without escaping its bounds', () => {
  assert.equal(recoverStamina(50, 1, true), 30);
  assert.equal(recoverStamina(5, 1, true), 0);
  assert.equal(recoverStamina(95, 1, false), 100);
});

test('armor absorbs up to three quarters of incoming damage before health', () => {
  assert.deepEqual(resolveDamage(100, 60, 10), {
    health: 97.5,
    armor: 52.5,
    absorbed: 7.5,
    dealt: 2.5,
  });
  assert.deepEqual(resolveDamage(90, 20, 40), {
    health: 70,
    armor: 0,
    absorbed: 20,
    dealt: 20,
  });
});

test('difficulty scales hostile damage and attack cadence', () => {
  assert.equal(resolveDamage(100, 0, 10, 'story').health, 93.5);
  assert.equal(resolveDamage(100, 0, 10, 'veteran').health, 86.5);
  assert.ok(enemyShotInterval(2, 'veteran') < enemyShotInterval(2, 'standard'));
  assert.ok(enemyShotInterval(2, 'story') > enemyShotInterval(2, 'standard'));
});

test('survival wave population scales but stays within the cap', () => {
  assert.equal(waveSize(1), 4);
  assert.equal(waveSize(4), 7);
  assert.equal(waveSize(100), 9);
});

test('key bindings accept unique keys and fall back safely on conflicts', () => {
  const defaults = { forward: 'KeyW', back: 'KeyS' };
  assert.deepEqual(normalizeBindings({ forward: 'ArrowUp' }, defaults), { forward: 'ArrowUp', back: 'KeyS' });
  assert.deepEqual(normalizeBindings({ forward: 'KeyS', back: 'KeyS' }, defaults), defaults);
  assert.deepEqual(normalizeBindings(null, defaults), defaults);
});

test('interaction range and checkpoint data are validated', () => {
  assert.equal(isInRange(3, 3.1), true);
  assert.equal(isInRange(3.2, 3.1), false);
  assert.deepEqual(normalizeCheckpoint({ mission: 2, stage: 1 }), { mission: 2, stage: 1 });
  assert.deepEqual(normalizeCheckpoint({ mission: 3, stage: 1 }), { mission: 0, stage: 0 });
  assert.deepEqual(normalizeCheckpoint({ mission: 0 }), { mission: 0, stage: 0 });
});

test('range checks reject negative and non-finite distances', () => {
  assert.equal(isInRange(0, 0), true);
  assert.equal(isInRange(-0.1, 1), false);
  assert.equal(isInRange(Number.NaN, 1), false);
  assert.equal(isInRange(Number.POSITIVE_INFINITY, 10), false);
});

test('stamina recovery ignores negative elapsed time and remains bounded', () => {
  assert.equal(recoverStamina(50, -5, false), 50);
  assert.equal(recoverStamina(120, 1, false), 100);
  assert.equal(recoverStamina(-10, 1, true), 0);
});

test('checkpoint validation rejects invalid mission and stage values', () => {
  assert.deepEqual(normalizeCheckpoint({ mission: -1, stage: 0 }), { mission: 0, stage: 0 });
  assert.deepEqual(normalizeCheckpoint({ mission: 1, stage: 3 }), { mission: 0, stage: 0 });
  assert.deepEqual(normalizeCheckpoint({ mission: 1.5, stage: 0 }), { mission: 0, stage: 0 });
});
