import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, stripBom } from '../js/lib/csv-parse.js';

test('splits simple records and fields', () => {
  const { rows, errors } = parseCsv('name,city\nAyesha,Lahore\nBilal,Karachi');
  assert.deepEqual(rows, [
    ['name', 'city'],
    ['Ayesha', 'Lahore'],
    ['Bilal', 'Karachi'],
  ]);
  assert.deepEqual(errors, []);
});

test('accepts CRLF, LF and lone CR line breaks', () => {
  const expected = [['a', 'b'], ['1', '2'], ['3', '4']];
  assert.deepEqual(parseCsv('a,b\r\n1,2\r\n3,4').rows, expected);
  assert.deepEqual(parseCsv('a,b\n1,2\n3,4').rows, expected);
  assert.deepEqual(parseCsv('a,b\r1,2\r3,4').rows, expected);
  assert.deepEqual(parseCsv('a,b\r\n1,2\n3,4\r').rows, expected);
});

test('a trailing line break does not add an empty record', () => {
  assert.deepEqual(parseCsv('a,b\r\n1,2\r\n').rows, [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv('a,b\n1,2\n').rows, [['a', 'b'], ['1', '2']]);
});

test('strips a UTF-8 byte order mark', () => {
  const { rows } = parseCsv('﻿id,name\n1,Sana');
  assert.deepEqual(rows[0], ['id', 'name']);
  assert.equal(stripBom('﻿x'), 'x');
  assert.equal(stripBom('x﻿'), 'x﻿');
});

test('quoted fields may contain delimiters', () => {
  const { rows } = parseCsv('name,address\n"Khan, Imran","House 4, Street 9"');
  assert.deepEqual(rows[1], ['Khan, Imran', 'House 4, Street 9']);
});

test('doubled quotes inside a quoted field become one quote', () => {
  const { rows, errors } = parseCsv('quote\n"She said ""salaam"" and left"\n""""');
  assert.deepEqual(rows, [['quote'], ['She said "salaam" and left'], ['"']]);
  assert.deepEqual(errors, []);
});

test('quoted fields may contain line breaks of any style', () => {
  const { rows } = parseCsv('id,note\r\n1,"line one\r\nline two"\r\n2,"a\nb\rc"\r\n');
  assert.deepEqual(rows, [
    ['id', 'note'],
    ['1', 'line one\r\nline two'],
    ['2', 'a\nb\rc'],
  ]);
});

test('empty fields and empty quoted fields are kept', () => {
  assert.deepEqual(parseCsv('a,,c\n,,\n"",x,""').rows, [
    ['a', '', 'c'],
    ['', '', ''],
    ['', 'x', ''],
  ]);
});

test('a trailing delimiter means a trailing empty field', () => {
  assert.deepEqual(parseCsv('a,b,\n1,2,').rows, [['a', 'b', ''], ['1', '2', '']]);
});

test('blank lines are skipped by default and kept on request', () => {
  const input = 'a\n\n1\n\n';
  assert.deepEqual(parseCsv(input).rows, [['a'], ['1']]);
  assert.deepEqual(parseCsv(input, { skipEmptyLines: false }).rows, [['a'], [''], ['1'], ['']]);
});

test('a line holding only an empty quoted field is not blank', () => {
  assert.deepEqual(parseCsv('a\n""\nb').rows, [['a'], [''], ['b']]);
});

test('spaces around fields are preserved', () => {
  assert.deepEqual(parseCsv(' a , b ').rows, [[' a ', ' b ']]);
});

test('a quote in the middle of an unquoted field is literal', () => {
  const { rows, errors } = parseCsv('size\n5"\n12" pipe');
  assert.deepEqual(rows, [['size'], ['5"'], ['12" pipe']]);
  assert.deepEqual(errors, []);
});

test('reports an unclosed quote with its line and keeps the rest', () => {
  const { rows, errors } = parseCsv('a,b\n1,"open\n2,3');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].row, 2);
  assert.equal(errors[0].line, 2);
  assert.match(errors[0].message, /never closed/);
  assert.deepEqual(rows, [['a', 'b'], ['1', 'open\n2,3']]);
});

test('reports text after a closing quote and keeps it in the field', () => {
  const { rows, errors } = parseCsv('a,b\n"x"y,z');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 2);
  assert.deepEqual(rows[1], ['xy', 'z']);
});

test('line numbers account for line breaks inside quoted fields', () => {
  const { errors } = parseCsv('a\n"one\ntwo"\n"three"x');
  assert.equal(errors[0].line, 4);
  assert.equal(errors[0].row, 3);
});

test('supports other delimiters', () => {
  assert.deepEqual(parseCsv('a;b\n"1;2";3', { delimiter: ';' }).rows, [['a', 'b'], ['1;2', '3']]);
  assert.deepEqual(parseCsv('a\tb\n1\t2', { delimiter: '\t' }).rows, [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv('a|b\n1|2', { delimiter: '|' }).rows, [['a', 'b'], ['1', '2']]);
});

test('commas are plain text when another delimiter is used', () => {
  assert.deepEqual(parseCsv('1,5;2,5', { delimiter: ';' }).rows, [['1,5', '2,5']]);
});

test('rejects delimiters that cannot work', () => {
  assert.throws(() => parseCsv('a', { delimiter: '' }), TypeError);
  assert.throws(() => parseCsv('a', { delimiter: ',,' }), TypeError);
  assert.throws(() => parseCsv('a', { delimiter: '"' }), TypeError);
  assert.throws(() => parseCsv('a', { delimiter: '\n' }), TypeError);
});

test('empty input gives no rows', () => {
  assert.deepEqual(parseCsv('').rows, []);
  assert.deepEqual(parseCsv('﻿').rows, []);
  assert.deepEqual(parseCsv('\r\n').rows, []);
});

test('keeps unicode text intact', () => {
  assert.deepEqual(parseCsv('شہر,emoji\nلاہور,"✓ 😀"').rows, [['شہر', 'emoji'], ['لاہور', '✓ 😀']]);
});
