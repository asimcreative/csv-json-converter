import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inferValue, toNumber } from '../js/lib/infer.js';

test('turns plain numbers into numbers', () => {
  assert.equal(inferValue('0'), 0);
  assert.equal(inferValue('42'), 42);
  assert.equal(inferValue('-17'), -17);
  assert.equal(inferValue('3.14'), 3.14);
  assert.equal(inferValue('0.5'), 0.5);
  assert.equal(inferValue('1e6'), 1e6);
  assert.equal(inferValue('2.5E-3'), 0.0025);
});

test('keeps leading-zero values such as phone numbers and postcodes as strings', () => {
  assert.equal(inferValue('03001234567'), '03001234567');
  assert.equal(inferValue('007'), '007');
  assert.equal(inferValue('00.5'), '00.5');
  assert.equal(inferValue('-01'), '-01');
});

test('keeps other number-like text as strings', () => {
  for (const text of ['+923001234567', '1,000', '1 000', '.5', '5.', '1.2.3', '0x1F', 'Infinity', 'NaN', '12abc', ' 12', '12 ', '1_000', '--1']) {
    assert.equal(inferValue(text), text, text);
  }
});

test('keeps numbers that would lose precision as strings', () => {
  assert.equal(inferValue('9007199254740993'), '9007199254740993');
  assert.equal(inferValue('4111111111111111'), '4111111111111111');
  assert.equal(inferValue('0.1234567890123456789'), '0.1234567890123456789');
  assert.equal(inferValue('123456789012345'), 123456789012345);
});

test('trailing zeros after the point do not count as precision', () => {
  assert.equal(inferValue('1.50'), 1.5);
  assert.equal(inferValue('100'), 100);
});

test('keeps "-0" and overflowing exponents as strings', () => {
  assert.equal(inferValue('-0'), '-0');
  assert.equal(inferValue('1e400'), '1e400');
});

test('turns true, false and null into JSON values, any case', () => {
  assert.equal(inferValue('true'), true);
  assert.equal(inferValue('FALSE'), false);
  assert.equal(inferValue('True'), true);
  assert.equal(inferValue('null'), null);
  assert.equal(inferValue('NULL'), null);
});

test('does not treat yes/no or 1/0 words as booleans', () => {
  assert.equal(inferValue('yes'), 'yes');
  assert.equal(inferValue('no'), 'no');
  assert.equal(inferValue('1'), 1);
});

test('empty cells stay empty strings unless asked otherwise', () => {
  assert.equal(inferValue(''), '');
  assert.equal(inferValue('', { emptyAsNull: true }), null);
  assert.equal(inferValue(' ', { emptyAsNull: true }), ' ');
});

test('toNumber returns undefined for text that should stay text', () => {
  assert.equal(toNumber('12'), 12);
  assert.equal(toNumber('012'), undefined);
  assert.equal(toNumber('abc'), undefined);
});
