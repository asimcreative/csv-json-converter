import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectDelimiter, delimiterName, scoreDelimiter } from '../js/lib/delimiter.js';

test('detects comma', () => {
  assert.equal(detectDelimiter('id,name,city\n1,Ali,Lahore\n2,Sara,Multan'), ',');
});

test('detects semicolon, common in European exports', () => {
  assert.equal(detectDelimiter('name;price\nTea;1,50\nRusk;2,25'), ';');
});

test('detects tab', () => {
  assert.equal(detectDelimiter('a\tb\tc\n1\t2\t3\n4\t5\t6'), '\t');
});

test('detects pipe', () => {
  assert.equal(detectDelimiter('sku|title|qty\nA1|Mug|3\nB2|Cap|9'), '|');
});

test('ignores delimiters inside quoted fields', () => {
  const text = 'name;note\n"Raza";"one, two, three, four"\n"Hina";"a, b, c, d"';
  assert.equal(detectDelimiter(text), ';');
});

test('prefers the delimiter that splits rows consistently', () => {
  const text = 'a,b,c\n1,2,3\n4,5,6\n"x;y;z;w",7,8';
  assert.equal(detectDelimiter(text), ',');
});

test('falls back to comma for a single column or empty text', () => {
  assert.equal(detectDelimiter('just one column\nand another row'), ',');
  assert.equal(detectDelimiter(''), ',');
});

test('handles a BOM and CRLF', () => {
  assert.equal(detectDelimiter('﻿a;b\r\n1;2\r\n'), ';');
});

test('scores a large sample without being thrown by a cut-off last row', () => {
  const row = '"value, with comma"\tother\tthird\n';
  const big = 'h1\th2\th3\n' + row.repeat(5000);
  assert.ok(big.length > 64 * 1024);
  assert.equal(detectDelimiter(big), '\t');
  const score = scoreDelimiter(big.slice(0, 1000), '\t', true);
  assert.equal(score.fields, 3);
  assert.equal(score.consistency, 1);
});

test('names delimiters for messages', () => {
  assert.equal(delimiterName(','), 'comma');
  assert.equal(delimiterName('\t'), 'tab');
  assert.equal(delimiterName('~'), '"~"');
});
