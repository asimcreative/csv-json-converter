import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatten, isPlainObject, unflatten } from '../js/lib/flatten.js';

const nested = {
  id: 7,
  user: { name: 'Ali', address: { city: 'Lahore', zip: '54000' } },
  tags: ['red', 'blue'],
  orders: [{ sku: 'A1', qty: 2 }, { sku: 'B2', qty: 1 }],
  active: true,
  note: null,
};

const flat = {
  id: 7,
  'user.name': 'Ali',
  'user.address.city': 'Lahore',
  'user.address.zip': '54000',
  'tags.0': 'red',
  'tags.1': 'blue',
  'orders.0.sku': 'A1',
  'orders.0.qty': 2,
  'orders.1.sku': 'B2',
  'orders.1.qty': 1,
  active: true,
  note: null,
};

test('flattens nested objects and arrays to dot keys', () => {
  assert.deepEqual(flatten(nested), flat);
});

test('unflattens dot keys back to objects and arrays', () => {
  assert.deepEqual(unflatten(flat), nested);
});

test('round-trips', () => {
  assert.deepEqual(unflatten(flatten(nested)), nested);
});

test('keeps empty objects and arrays as values', () => {
  const value = { a: {}, b: [], c: { d: [] } };
  assert.deepEqual(flatten(value), { a: {}, b: [], 'c.d': [] });
  assert.deepEqual(unflatten(flatten(value)), value);
});

test('supports a custom separator', () => {
  assert.deepEqual(flatten({ a: { b: 1 } }, { separator: '/' }), { 'a/b': 1 });
  assert.deepEqual(unflatten({ 'a/b': 1, 'c.d': 2 }, { separator: '/' }), { a: { b: 1 }, 'c.d': 2 });
});

test('a non-object value flattens under "value"', () => {
  assert.deepEqual(flatten(5), { value: 5 });
  assert.deepEqual(flatten('x'), { value: 'x' });
});

test('missing array indexes become null', () => {
  assert.deepEqual(unflatten({ 'list.0': 'a', 'list.2': 'c' }), { list: ['a', null, 'c'] });
});

test('index keys that are not a sensible list stay an object', () => {
  assert.deepEqual(unflatten({ 'a.99999': 1 }), { a: { 99999: 1 } });
  assert.deepEqual(unflatten({ 'a.01': 1 }), { a: { '01': 1 } });
});

test('numeric top-level column names keep the row an object', () => {
  assert.deepEqual(unflatten({ 0: 'a', 1: 'b' }), { 0: 'a', 1: 'b' });
});

test('keys with empty segments are kept whole', () => {
  assert.deepEqual(unflatten({ 'a..b': 1, '.x': 2, 'y.': 3 }), { 'a..b': 1, '.x': 2, 'y.': 3 });
});

test('reports clashing keys and keeps the first one', () => {
  const warnings = [];
  assert.deepEqual(unflatten({ a: 1, 'a.b': 2 }, { warnings }), { a: 1 });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /"a\.b"/);

  const more = [];
  assert.deepEqual(unflatten({ 'a.b': 2, a: 1 }, { warnings: more }), { a: { b: 2 } });
  assert.equal(more.length, 1);
});

test('does not pollute Object.prototype', () => {
  const result = unflatten({ '__proto__.polluted': 'yes', 'constructor.prototype.bad': 'yes' });
  assert.equal(/** @type {any} */ ({}).polluted, undefined);
  assert.equal(/** @type {any} */ ({}).bad, undefined);
  assert.equal(Object.getPrototypeOf(result), Object.prototype);
  assert.ok(Object.hasOwn(result, '__proto__'));
});

test('flatten keeps a "__proto__" key as a plain property', () => {
  const input = JSON.parse('{"__proto__": {"x": 1}}');
  const result = flatten(input);
  assert.deepEqual(Object.keys(result), ['__proto__.x']);
  assert.equal(/** @type {any} */ ({}).x, undefined);
});

test('isPlainObject', () => {
  assert.equal(isPlainObject({}), true);
  assert.equal(isPlainObject(Object.create(null)), true);
  assert.equal(isPlainObject([]), false);
  assert.equal(isPlainObject(null), false);
  assert.equal(isPlainObject(new Date()), false);
});

test('reports keys that two different paths flatten to', () => {
  const collisions = [];
  assert.deepEqual(flatten({ 'a.b': 1, a: { b: 2 }, c: 3 }, { collisions }), { 'a.b': 2, c: 3 });
  assert.deepEqual(collisions, ['a.b']);

  const none = [];
  flatten(nested, { collisions: none });
  assert.deepEqual(none, []);
});
