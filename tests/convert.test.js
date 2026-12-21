import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvToJson, formatJson, jsonToCsv, parseJson, toTable, uniqueHeaders } from '../js/lib/convert.js';

test('CSV with a header becomes an array of objects with string values', () => {
  const result = csvToJson('name,phone,age\r\nAyesha,03001234567,29\r\n');
  assert.deepEqual(result.data, [{ name: 'Ayesha', phone: '03001234567', age: '29' }]);
  assert.equal(result.delimiter, ',');
  assert.deepEqual(result.headers, ['name', 'phone', 'age']);
  assert.deepEqual(result.rows, [['Ayesha', '03001234567', '29']]);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});

test('an Excel "sep=" first line sets the delimiter and is not data', () => {
  const result = csvToJson('\uFEFFsep=;\r\nitem;price\r\nTea;2,5\r\nRice;"3');
  assert.equal(result.delimiter, ';');
  assert.deepEqual(result.data, [{ item: 'Tea', price: '2,5' }, { item: 'Rice', price: '3' }]);
  assert.equal(result.errors[0].line, 4);
  // A delimiter picked by hand wins, but the line is still dropped.
  assert.deepEqual(csvToJson('sep=;\na,b\n1,2', { delimiter: ',' }).data, [{ a: '1', b: '2' }]);
  // Ordinary headers that only start with "sep" are data.
  assert.deepEqual(csvToJson('sep=x,b\n1,2').headers, ['sep=x', 'b']);
});

test('type inference converts values but keeps phone numbers as strings', () => {
  const csv = 'name,phone,age,member,score,notes\nAyesha,03001234567,29,TRUE,,null';
  const { data } = csvToJson(csv, { inferTypes: true });
  assert.deepEqual(data, [{ name: 'Ayesha', phone: '03001234567', age: 29, member: true, score: '', notes: null }]);
  const withNull = csvToJson(csv, { inferTypes: true, emptyAsNull: true });
  assert.equal(/** @type {any} */ (withNull.data[0]).score, null);
});

test('detects the delimiter unless one is given', () => {
  assert.equal(csvToJson('a;b\n1;2').delimiter, ';');
  const forced = csvToJson('a;b\n1;2', { delimiter: ',' });
  assert.equal(forced.delimiter, ',');
  assert.deepEqual(forced.data, [{ 'a;b': '1;2' }]);
});

test('without a header row, rows become arrays', () => {
  const result = csvToJson('1,2\n3,4', { header: false, inferTypes: true });
  assert.deepEqual(result.data, [[1, 2], [3, 4]]);
  assert.deepEqual(result.headers, ['column_1', 'column_2']);
  assert.deepEqual(result.rows, [['1', '2'], ['3', '4']]);
});

test('blank and repeated header names are made unique', () => {
  assert.deepEqual(uniqueHeaders(['id', '', 'id', 'id', ' ']), ['id', 'column_2', 'id_2', 'id_3', 'column_5']);
  const result = csvToJson('id,id\n1,2');
  assert.deepEqual(result.data, [{ id: '1', id_2: '2' }]);
  assert.equal(result.warnings.length, 1);
});

test('short and long rows are filled and reported', () => {
  const result = csvToJson('a,b\n1\n1,2,3');
  assert.deepEqual(result.data, [{ a: '1', b: '' }, { a: '1', b: '2', column_3: '3' }]);
  assert.deepEqual(result.headers, ['a', 'b', 'column_3']);
  assert.equal(result.warnings.length, 2);
  assert.match(result.warnings[0], /Row 2 has 1 field, the header has 2/);
});

test('caps per-row warnings', () => {
  const csv = 'a,b\n' + '1\n'.repeat(9);
  const { warnings } = csvToJson(csv);
  assert.equal(warnings.length, 6);
  assert.match(warnings[5], /4 more rows/);
});

test('unflattens dot-key columns into nested objects', () => {
  const csv = 'id,user.name,user.city,tags.0,tags.1\n1,Ali,Lahore,a,b';
  const { data } = csvToJson(csv, { unflatten: true, inferTypes: true });
  assert.deepEqual(data, [{ id: 1, user: { name: 'Ali', city: 'Lahore' }, tags: ['a', 'b'] }]);
});

test('passes parser errors through', () => {
  const { errors } = csvToJson('a\n"open');
  assert.equal(errors.length, 1);
});

test('empty CSV gives an empty array', () => {
  assert.deepEqual(csvToJson('').data, []);
  assert.deepEqual(csvToJson('﻿\r\n').headers, []);
});

test('header names cannot reach the prototype', () => {
  const { data } = csvToJson('__proto__,x\nbad,1');
  const record = /** @type {any} */ (data[0]);
  assert.ok(Object.hasOwn(record, '__proto__'));
  assert.equal(Object.getPrototypeOf(record), Object.prototype);
});

test('JSON array of objects becomes CSV with a header of all keys', () => {
  const json = JSON.stringify([{ id: 1, name: 'Ali' }, { id: 2, city: 'Quetta' }]);
  const result = jsonToCsv(json);
  assert.equal(result.csv, 'id,name,city\r\n1,Ali,\r\n2,,Quetta\r\n');
  assert.deepEqual(result.headers, ['id', 'name', 'city']);
  assert.deepEqual(result.rows, [['1', 'Ali', ''], ['2', '', 'Quetta']]);
});

test('nested JSON is flattened to dot-key columns by default', () => {
  const json = JSON.stringify([{ id: 1, user: { name: 'Ali' }, tags: ['x', 'y'] }]);
  assert.equal(jsonToCsv(json).csv, 'id,user.name,tags.0,tags.1\r\n1,Ali,x,y\r\n');
});

test('empty parents next to flattened children are dropped', () => {
  const json = JSON.stringify([
    { id: 1, tags: ['a'], supplier: { name: 'X' } },
    { id: 2, tags: [], supplier: null },
  ]);
  assert.equal(jsonToCsv(json).csv, 'id,tags.0,supplier.name\r\n1,a,X\r\n2,,\r\n');
  // A parent column that holds a real value is kept.
  const mixed = JSON.stringify([{ a: { b: 1 } }, { a: 'text' }]);
  assert.deepEqual(jsonToCsv(mixed).headers, ['a.b', 'a']);
});

test('nested JSON can be kept as JSON text in one cell', () => {
  const json = JSON.stringify([{ id: 1, user: { name: 'Ali' } }]);
  assert.equal(jsonToCsv(json, { flatten: false }).csv, 'id,user\r\n1,"{""name"":""Ali""}"\r\n');
});

test('CSV to JSON to CSV round-trips nested data', () => {
  const csv = 'id,user.name,tags.0\r\n1,Ali,x\r\n';
  const { data } = csvToJson(csv, { unflatten: true, inferTypes: true });
  assert.equal(jsonToCsv(formatJson(data)).csv, csv);
});

test('honours delimiter, header, newline and BOM options', () => {
  const json = '[{"a":"x;y","b":2}]';
  assert.equal(jsonToCsv(json, { delimiter: ';' }).csv, 'a;b\r\n"x;y";2\r\n');
  assert.equal(jsonToCsv(json, { header: false }).csv, 'x;y,2\r\n');
  assert.equal(jsonToCsv(json, { newline: '\n' }).csv, 'a,b\nx;y,2\n');
  assert.ok(jsonToCsv(json, { bom: true }).csv.startsWith('﻿a,b'));
});

test('accepts a single object, arrays of arrays and plain values', () => {
  assert.equal(jsonToCsv('{"a":1,"b":null}').csv, 'a,b\r\n1,\r\n');
  assert.equal(jsonToCsv('[["h1","h2"],[1,2]]').csv, 'h1,h2\r\n1,2\r\n');
  assert.deepEqual(jsonToCsv('[["h1","h2"],[1,2]]').headers, ['h1', 'h2']);
  assert.equal(jsonToCsv('[1,"two",true]').csv, 'value\r\n1\r\ntwo\r\ntrue\r\n');
  const single = jsonToCsv('42');
  assert.equal(single.csv, 'value\r\n42\r\n');
  assert.equal(single.warnings.length, 1);
});

test('an empty array gives empty CSV', () => {
  assert.equal(jsonToCsv('[]').csv, '');
});

test('reads newline-delimited JSON', () => {
  const result = jsonToCsv('{"a":1}\n{"a":2}\n');
  assert.equal(result.format, 'ndjson');
  assert.equal(result.csv, 'a\r\n1\r\n2\r\n');
  assert.equal(result.warnings.length, 1);
});

test('invalid JSON throws a SyntaxError', () => {
  assert.throws(() => parseJson('{"a":'), SyntaxError);
  assert.throws(() => jsonToCsv('[1,2'), SyntaxError);
  assert.throws(() => parseJson('{"a":1}\nnot json'), SyntaxError);
});

test('whole numbers too long for a double keep every digit', () => {
  const json = '[{"id":12345678901234567890,"n":-9007199254740993,"safe":9007199254740991,"text":"\\"id\\": 12345678901234567890","f":0.1234567890123456789}]';
  assert.deepEqual(parseJson(json).value, [
    {
      id: '12345678901234567890',
      n: '-9007199254740993',
      safe: 9007199254740991,
      text: '"id": 12345678901234567890',
      f: 0.12345678901234568,
    },
  ]);
  assert.equal(jsonToCsv('[{"id":12345678901234567890}]').csv, 'id\r\n12345678901234567890\r\n');
  assert.equal(jsonToCsv('{"id":12345678901234567890}\n{"id":1}').csv, 'id\r\n12345678901234567890\r\n1\r\n');
});

test('parseJson ignores a BOM', () => {
  assert.deepEqual(parseJson('﻿[1]').value, [1]);
});

test('toTable reports whether the input was already tabular', () => {
  assert.equal(toTable([[1]]).tabular, true);
  assert.equal(toTable([{ a: 1 }]).tabular, false);
});

test('formatJson indents with spaces, tabs or not at all', () => {
  assert.equal(formatJson({ a: 1 }, 0), '{"a":1}');
  assert.equal(formatJson({ a: 1 }, 2), '{\n  "a": 1\n}');
  assert.equal(formatJson({ a: 1 }, '\t'), '{\n\t"a": 1\n}');
});

test('jsonToCsv warns when flattening makes two keys collide', () => {
  const result = jsonToCsv('[{"a.b":1,"a":{"b":2}},{"a.b":3,"a":{"b":4}}]');
  assert.equal(result.csv, 'a.b\r\n2\r\n4\r\n');
  const warning = result.warnings.filter((w) => w.includes('flatten to'));
  assert.equal(warning.length, 1);
  assert.match(warning[0], /"a\.b"/);

  // With flattening off both keys are kept, so there is nothing to warn about.
  const kept = jsonToCsv('[{"a.b":1,"a":{"b":2}}]', { flatten: false });
  assert.equal(kept.csv, 'a.b,a\r\n1,"{""b"":2}"\r\n');
  assert.deepEqual(kept.warnings, []);
});
