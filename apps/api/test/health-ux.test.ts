import assert from 'node:assert/strict';
import test from 'node:test';
import { daysAround } from '../../mobile/src/utils/dates.js';
import { isHealthIntakeLate } from '../../mobile/src/utils/health.js';

test('dose dispensada no dia não conta como atrasada', () => {
  const now = new Date(2026, 10, 14, 10, 0);
  assert.equal(isHealthIntakeLate({ time: '08:00', consumedAt: null }, '2026-11-14', now), true);
  assert.equal(isHealthIntakeLate({ time: '08:00', consumedAt: null, dismissedAt: '2026-11-14T11:00:00.000Z' }, '2026-11-14', now), false);
  assert.equal(isHealthIntakeLate({ time: '08:00', consumedAt: '2026-11-14T11:00:00.000Z' }, '2026-11-14', now), false);
  assert.equal(isHealthIntakeLate({ time: '20:00', consumedAt: null }, '2026-11-14', now), false);
  assert.equal(isHealthIntakeLate({ time: null, consumedAt: null }, '2026-11-14', now), false);
});

test('faixa de dias mostra sete dias e nunca passa de hoje', () => {
  assert.deepEqual(daysAround('2026-11-14', '2026-11-14'), ['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14']);
  assert.deepEqual(daysAround('2026-11-13', '2026-11-14').at(-1), '2026-11-14');
  const past = daysAround('2026-10-01', '2026-11-14');
  assert.equal(past.length, 7);
  assert.equal(past[3], '2026-10-01');
  assert.equal(past.at(-1), '2026-10-04');
});
