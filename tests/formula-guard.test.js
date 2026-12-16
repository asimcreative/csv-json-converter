import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardFormula, needsFormulaGuard, stringifyCsv } from '../js/lib/csv-write.js';
import { jsonToCsv } from '../js/lib/convert.js';
import { parseCsv } from '../js/lib/csv-parse.js';

test('text starting with = + - @ tab or carriage return gets a leading quote', () => {
  assert.equal(guardFormula('=SUM(A1:A9)'), "'=SUM(A1:A9)");
  assert.equal(guardFormula('+cmd|" /C calc"!A0'), '\'+cmd|" /C calc"!A0');
  assert.equal(guardFormula('-2+3'), "'-2+3");
  assert.equal(guardFormula('@SUM(1)'), "'@SUM(1)");
  assert.equal(guardFormula('\t=1+1'), "'\t=1+1");
  assert.equal(guardFormula('\r=1+1'), "'\r=1+1");
  assert.equal(guardFormula('-'), "'-");
});

test('other text, numbers and non-strings are left alone', () => {
  assert.equal(guardFormula('Ayesha'), 'Ayesha');
  assert.equal(guardFormula('a=b'), 'a=b');
  assert.equal(guardFormula(' =1'), ' =1');
  assert.equal(guardFormula(''), '');
  assert.equal(guardFormula(-5), -5);
  assert.equal(guardFormula(null), null);
  assert.equal(guardFormula(true), true);
});

test('strings that are just a plain number are not guarded', () => {
  for (const text of ['-5', '+5', '-3.25', '-.5', '+1e3', '+923001234567']) {
    assert.equal(needsFormulaGuard(text), false, text);
  }
  for (const text of ['-5-5', '+1+1', '-5 ', '- 5', '-0x1F', '-1,5']) {
    assert.equal(needsFormulaGuard(text), true, text);
  }
});

test('stringifyCsv guards by default and quotes the result when needed', () => {
  assert.equal(stringifyCsv([['=1+1', -5, '-5', 'ok']]), "'=1+1,-5,-5,ok\r\n");
  assert.equal(stringifyCsv([['=A1,B1']]), '"\'=A1,B1"\r\n');
  assert.equal(stringifyCsv([['\t=1']], { delimiter: '\t' }), '"\'\t=1"\r\n');
  assert.equal(stringifyCsv([['\r=1']]), '"\'\r=1"\r\n');
});

test('stringifyCsv can turn the guard off', () => {
  assert.equal(stringifyCsv([['=1+1', '@x']], { formulaGuard: false }), '=1+1,@x\r\n');
});

test('jsonToCsv guards text cells, keeps JSON numbers and reports what it changed', () => {
  const json = JSON.stringify([
    { name: '=HYPERLINK("http://example.com","x")', balance: -5, note: '-5', tag: '@team' },
    { name: 'Ali', balance: 10, note: 'fine', tag: '+cmd' },
  ]);
  const { csv, warnings } = jsonToCsv(json);
  const rows = parseCsv(csv).rows;
  assert.deepEqual(rows, [
    ['name', 'balance', 'note', 'tag'],
    ['\'=HYPERLINK("http://example.com","x")', '-5', '-5', "'@team"],
    ['Ali', '10', 'fine', "'+cmd"],
  ]);
  assert.ok(warnings.some((w) => /^3 cells starting with =, \+, -, @/.test(w)), warnings.join(' | '));
});

test('jsonToCsv guards header names too', () => {
  const { csv } = jsonToCsv('[{"=x": 1}]');
  assert.equal(csv, "'=x\r\n1\r\n");
});

test('jsonToCsv writes text exactly when the guard is off', () => {
  const { csv, warnings } = jsonToCsv('[{"f":"=1+1"}]', { formulaGuard: false });
  assert.equal(csv, 'f\r\n=1+1\r\n');
  assert.deepEqual(warnings, []);
});
