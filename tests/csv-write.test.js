import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellText, escapeField, stringifyCsv } from '../js/lib/csv-write.js';
import { parseCsv } from '../js/lib/csv-parse.js';

test('writes plain rows with CRLF line endings', () => {
  assert.equal(stringifyCsv([['a', 'b'], [1, 2]]), 'a,b\r\n1,2\r\n');
});

test('rejects delimiters that the parser could not read back', () => {
  for (const delimiter of ['', ',,', '"', '\n', '\r']) {
    assert.throws(() => stringifyCsv([['a', 'b']], { delimiter }), TypeError, JSON.stringify(delimiter));
  }
  assert.equal(stringifyCsv([['a', 'b']], { delimiter: '\t' }), 'a\tb\r\n');
});

test('can use LF line endings', () => {
  assert.equal(stringifyCsv([['a'], ['b']], { newline: '\n' }), 'a\nb\n');
});

test('quotes fields that need it and doubles quotes', () => {
  assert.equal(escapeField('Khan, Imran'), '"Khan, Imran"');
  assert.equal(escapeField('5" screen'), '"5"" screen"');
  assert.equal(escapeField('two\nlines'), '"two\nlines"');
  assert.equal(escapeField('cr\rhere'), '"cr\rhere"');
  assert.equal(escapeField(' padded '), '" padded "');
  assert.equal(escapeField('plain'), 'plain');
});

test('quoting follows the chosen delimiter', () => {
  assert.equal(escapeField('a,b', ';'), 'a,b');
  assert.equal(escapeField('a;b', ';'), '"a;b"');
  assert.equal(escapeField('a\tb', '\t'), '"a\tb"');
});

test('quoteAll quotes every field', () => {
  assert.equal(stringifyCsv([['a', 1]], { quoteAll: true }), '"a","1"\r\n');
});

test('converts values to cell text', () => {
  assert.equal(cellText(null), '');
  assert.equal(cellText(undefined), '');
  assert.equal(cellText(true), 'true');
  assert.equal(cellText(0), '0');
  assert.equal(cellText(NaN), '');
  assert.equal(cellText({ a: 1 }), '{"a":1}');
  assert.equal(cellText([1, 2]), '[1,2]');
});

test('adds a byte order mark on request', () => {
  assert.equal(stringifyCsv([['x']], { bom: true }), '﻿x\r\n');
});

test('empty input writes nothing', () => {
  assert.equal(stringifyCsv([]), '');
});

test('a lone empty field is quoted so it survives a round trip', () => {
  const csv = stringifyCsv([['a'], [''], ['b']]);
  assert.equal(csv, 'a\r\n""\r\nb\r\n');
  assert.deepEqual(parseCsv(csv).rows, [['a'], [''], ['b']]);
});

test('round-trips awkward content through the parser', () => {
  const rows = [
    ['id', 'text', 'empty'],
    ['1', 'He said "hi", then\r\nleft', ''],
    ['2', '  spaces  ', ''],
    ['3', 'semi;colon|pipe\ttab', '""'],
  ];
  for (const delimiter of [',', ';', '\t', '|']) {
    const csv = stringifyCsv(rows, { delimiter });
    assert.deepEqual(parseCsv(csv, { delimiter }).rows, rows, `delimiter ${JSON.stringify(delimiter)}`);
  }
});
