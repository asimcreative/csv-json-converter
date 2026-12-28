import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeText, extension, formatBytes, modeForFile, outputFileName } from '../js/lib/files.js';

test('reads the extension', () => {
  assert.equal(extension('report.CSV'), 'csv');
  assert.equal(extension('archive.tar.json'), 'json');
  assert.equal(extension('README'), '');
  assert.equal(extension('folder.v2/file'), '');
});

test('picks the conversion from the extension', () => {
  assert.equal(modeForFile('users.json', 'a,b'), 'json2csv');
  assert.equal(modeForFile('events.ndjson', ''), 'json2csv');
  assert.equal(modeForFile('users.csv', '[1]'), 'csv2json');
  assert.equal(modeForFile('users.tsv', ''), 'csv2json');
});

test('sniffs the content when the extension does not say', () => {
  assert.equal(modeForFile('export.txt', '  \n [{"a":1}]'), 'json2csv');
  assert.equal(modeForFile('export.txt', '\uFEFF{"a":1}'), 'json2csv');
  assert.equal(modeForFile('export.txt', 'a,b\n1,2'), 'csv2json');
  assert.equal(modeForFile('', ''), 'csv2json');
});

test('names the output after the input', () => {
  assert.equal(outputFileName('customers.csv', 'csv2json'), 'customers.json');
  assert.equal(outputFileName('orders.2025.json', 'json2csv'), 'orders.2025.csv');
  assert.equal(outputFileName('C:\\Users\\me\\list.tsv', 'csv2json'), 'list.json');
  assert.equal(outputFileName('', 'csv2json'), 'data.json');
  assert.equal(outputFileName('', 'json2csv'), 'data.csv');
  assert.equal(outputFileName('a:b?.csv', 'csv2json'), 'a-b-.json');
});

test('formats byte sizes', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.00 MB');
  assert.equal(formatBytes(1024 * 1024 - 1), '1.00 MB');
  assert.equal(formatBytes(1024 * 1024 - 52), '1023.9 KB');
});

test('decodes UTF-8 with and without a BOM', () => {
  const plain = new TextEncoder().encode('شہر,city');
  assert.deepEqual(decodeText(plain), { text: 'شہر,city', encoding: 'UTF-8' });
  const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...plain]);
  assert.equal(decodeText(withBom).text, 'شہر,city');
});

test('decodes UTF-16 little and big endian with a BOM', () => {
  const le = new Uint8Array([0xff, 0xfe, 0x61, 0x00, 0x2c, 0x00, 0x62, 0x00]);
  assert.deepEqual(decodeText(le), { text: 'a,b', encoding: 'UTF-16 LE' });
  const be = new Uint8Array([0xfe, 0xff, 0x00, 0x61, 0x00, 0x2c, 0x00, 0x62]);
  assert.deepEqual(decodeText(be), { text: 'a,b', encoding: 'UTF-16 BE' });
});

test('falls back to Windows-1252 for bytes that are not UTF-8', () => {
  // "café" saved by an old program: é is the single byte 0xE9.
  const bytes = new Uint8Array([0x63, 0x61, 0x66, 0xe9]);
  assert.deepEqual(decodeText(bytes), { text: 'café', encoding: 'Windows-1252' });
});
