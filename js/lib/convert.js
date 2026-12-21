import { parseCsv } from './csv-parse.js';
import { cellText, needsFormulaGuard, stringifyCsv } from './csv-write.js';
import { detectDelimiter } from './delimiter.js';
import { flatten, isPlainObject, unflatten } from './flatten.js';
import { inferValue } from './infer.js';

/**
 * The two conversions the page offers, built from the smaller pieces.
 * Pure module: no DOM, so the whole pipeline is covered by tests.
 */

const MAX_ROW_WARNINGS = 5;

/**
 * Makes header names usable as JSON keys: blank names become column_N and
 * repeated names get a _2, _3... suffix so no column is silently lost.
 *
 * @param {string[]} names
 * @returns {string[]}
 */
export function uniqueHeaders(names) {
  /** @type {Set<string>} */
  const used = new Set();
  return names.map((raw, index) => {
    const base = raw.trim() === '' ? `column_${index + 1}` : raw;
    let name = base;
    let n = 2;
    while (used.has(name)) name = `${base}_${n++}`;
    used.add(name);
    return name;
  });
}

/**
 * @typedef {object} CsvToJsonOptions
 * @property {string} [delimiter] "auto" (default) or one character.
 * @property {boolean} [header] First row holds column names. Default true.
 * @property {boolean} [inferTypes] Turn numbers, booleans and null into JSON
 *   values. Default false: every value stays a string.
 * @property {boolean} [emptyAsNull] With inferTypes, empty cells become null.
 * @property {boolean} [unflatten] Turn "a.b" columns into nested objects.
 */

/**
 * @typedef {object} CsvToJsonResult
 * @property {unknown[]} data Array of objects (with header) or of arrays.
 * @property {string} delimiter The delimiter used, detected or given.
 * @property {string[]} headers Column names for the table preview.
 * @property {string[][]} rows Data rows as text, for the table preview.
 * @property {import('./csv-parse.js').ParseIssue[]} errors
 * @property {string[]} warnings
 */

/** A first line such as "sep=;", which tells Excel the delimiter and is not data. */
const SEP_LINE = /^\uFEFF?sep=([^"\r\n])(?:\r\n|\r|\n)/i;

/**
 * @param {string} text
 * @param {CsvToJsonOptions} [options]
 * @returns {CsvToJsonResult}
 */
export function csvToJson(text, options = {}) {
  const header = options.header ?? true;
  const requested = options.delimiter ?? 'auto';
  const hint = SEP_LINE.exec(text);
  const source = hint ? text.slice(hint[0].length) : text;
  const delimiter = requested === 'auto' ? (hint?.[1] ?? detectDelimiter(source)) : requested;
  const convert = options.inferTypes
    ? (/** @type {string} */ cell) => inferValue(cell, { emptyAsNull: options.emptyAsNull })
    : (/** @type {string} */ cell) => cell;

  const { rows: parsed, errors } = parseCsv(source, { delimiter });
  // Reported line numbers count from the top of the file, "sep=" line included.
  if (hint) for (const error of errors) error.line += 1;
  /** @type {string[]} */
  const warnings = [];

  if (parsed.length === 0) {
    return { data: [], delimiter, headers: [], rows: [], errors, warnings };
  }

  const width = parsed.reduce((max, row) => Math.max(max, row.length), 0);

  if (!header) {
    const headers = Array.from({ length: width }, (_, i) => `column_${i + 1}`);
    return { data: parsed.map((row) => row.map(convert)), delimiter, headers, rows: parsed, errors, warnings };
  }

  const names = parsed[0];
  const body = parsed.slice(1);
  const headers = uniqueHeaders([...names, ...Array.from({ length: width - names.length }, () => '')]);

  if (names.some((name, i) => headers[i] !== name)) {
    warnings.push('Some column names were blank or repeated, so they were renamed to stay unique.');
  }

  let uneven = 0;
  const data = body.map((row, index) => {
    if (row.length !== names.length) {
      uneven++;
      if (uneven <= MAX_ROW_WARNINGS) {
        warnings.push(`Row ${index + 2} has ${row.length} field${row.length === 1 ? '' : 's'}, the header has ${names.length}.`);
      }
    }

    /** @type {Record<string, unknown>} */
    const record = {};
    // Short rows still get every header key, so all records share a shape.
    const count = Math.max(row.length, names.length);
    for (let i = 0; i < count; i++) {
      Object.defineProperty(record, headers[i], {
        value: convert(row[i] ?? ''),
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }

    return options.unflatten ? unflatten(record, { warnings: index === 0 ? warnings : undefined }) : record;
  });

  if (uneven > MAX_ROW_WARNINGS) {
    warnings.push(`${uneven - MAX_ROW_WARNINGS} more row${uneven - MAX_ROW_WARNINGS === 1 ? '' : 's'} with a different field count.`);
  }

  return { data, delimiter, headers, rows: body, errors, warnings };
}

/**
 * @typedef {object} JsonParseResult
 * @property {unknown} value
 * @property {'json' | 'ndjson'} format
 */

/**
 * Puts quotes around whole numbers that a double cannot hold, such as 64-bit
 * database IDs, so JSON.parse keeps every digit instead of rounding them.
 * Expects valid JSON: a backslash or a quote then only occurs in strings.
 *
 * @param {string} source
 */
function quoteBigIntegers(source) {
  let inString = false;
  return source.replace(/\\.|"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (token) => {
    if (token === '"') inString = !inString;
    if (inString || !/^-?\d{16,}$/.test(token)) return token;
    return String(Number(token)) === token ? token : `"${token}"`;
  });
}

/**
 * @param {string} source
 * @returns {unknown}
 */
function parseValue(source) {
  const value = JSON.parse(source);
  return /\d{16}/.test(source) ? JSON.parse(quoteBigIntegers(source)) : value;
}

/**
 * Parses JSON, falling back to newline-delimited JSON (one value per line).
 * Throws a SyntaxError with the original JSON message when neither works.
 * Whole numbers too long for a JavaScript number come back as strings.
 *
 * @param {string} text
 * @returns {JsonParseResult}
 */
export function parseJson(text) {
  const source = String(text ?? '').replace(/^﻿/, '');
  try {
    return { value: parseValue(source), format: 'json' };
  } catch (error) {
    const lines = source.split(/\r\n|\n|\r/).filter((line) => line.trim() !== '');
    if (lines.length > 1) {
      try {
        return { value: lines.map(parseValue), format: 'ndjson' };
      } catch {
        // Report the error from the whole-document attempt below.
      }
    }
    throw new SyntaxError(/** @type {Error} */ (error).message);
  }
}

/**
 * @typedef {object} JsonToCsvOptions
 * @property {string} [delimiter] Default ",".
 * @property {boolean} [header] Write a header row. Default true.
 * @property {boolean} [flatten] Spread nested objects over dot-key columns.
 *   When false, nested values are written as JSON text. Default true.
 * @property {'\r\n' | '\n'} [newline] Default CRLF.
 * @property {boolean} [bom] Start with a byte order mark (for Excel).
 * @property {boolean} [formulaGuard] Put a single quote in front of text
 *   cells that a spreadsheet would run as a formula. Default true.
 */

/**
 * @typedef {object} JsonToCsvResult
 * @property {string} csv
 * @property {string[]} headers
 * @property {string[][]} rows Data rows as text, for the table preview.
 * @property {string[]} warnings
 * @property {'json' | 'ndjson'} format
 */

/**
 * Converts parsed JSON to rows of cells. Accepts an array of objects, an
 * array of arrays, an array of plain values, or a single object.
 *
 * @param {unknown} value
 * @param {{ flatten?: boolean, header?: boolean }} [options]
 * @returns {{ headers: string[], rows: unknown[][], tabular: boolean, collisions: string[] }}
 */
export function toTable(value, options = {}) {
  const doFlatten = options.flatten ?? true;
  const items = Array.isArray(value) ? value : [value];

  // An array of arrays is already a table: write it as it is.
  if (items.length > 0 && items.every(Array.isArray)) {
    const raw = /** @type {unknown[][]} */ (items);
    const width = raw.reduce((max, row) => Math.max(max, row.length), 0);
    const useFirst = options.header ?? true;
    const headers = useFirst
      ? Array.from({ length: width }, (_, i) => cellText(raw[0][i]))
      : Array.from({ length: width }, (_, i) => `column_${i + 1}`);
    return { headers, rows: useFirst ? raw.slice(1) : raw, tabular: true, collisions: [] };
  }

  /** @type {string[]} */
  const collisions = [];
  /** @type {Record<string, unknown>[]} */
  const records = items.map((item) => {
    if (isPlainObject(item)) return doFlatten ? flatten(item, { collisions }) : item;
    return { value: item };
  });

  /** @type {string[]} */
  const headers = [];
  /** @type {Set<string>} */
  const seen = new Set();
  for (const record of records) {
    for (const key of Object.keys(record)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }

  const columns = doFlatten ? dropEmptyParents(headers, records) : headers;
  const rows = records.map((record) => columns.map((key) => (Object.hasOwn(record, key) ? record[key] : '')));
  return { headers: columns, rows, tabular: false, collisions };
}

/**
 * After flattening, a record with `tags: []` or `supplier: null` adds a
 * "tags" or "supplier" column next to "tags.0" or "supplier.name" from the
 * other records. When such a parent column holds nothing but empty values,
 * it is dropped so the CSV has one clean set of columns that unflattens back.
 *
 * @param {string[]} headers
 * @param {Record<string, unknown>[]} records
 */
function dropEmptyParents(headers, records) {
  const isEmpty = (/** @type {unknown} */ value) =>
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0) ||
    (isPlainObject(value) && Object.keys(value).length === 0);

  return headers.filter((key) => {
    const hasChildren = headers.some((other) => other.startsWith(key + '.'));
    if (!hasChildren) return true;
    return !records.every((record) => isEmpty(record[key]));
  });
}

/**
 * @param {string} text
 * @param {JsonToCsvOptions} [options]
 * @returns {JsonToCsvResult}
 */
export function jsonToCsv(text, options = {}) {
  const header = options.header ?? true;
  const { value, format } = parseJson(text);
  /** @type {string[]} */
  const warnings = [];

  if (format === 'ndjson') warnings.push('Read as newline-delimited JSON, one record per line.');
  if (value === null || typeof value !== 'object') {
    warnings.push('The JSON is a single value, so it was written as one cell.');
  }

  const { headers, rows, collisions } = toTable(value, { flatten: options.flatten, header });
  if (collisions.length > 0) {
    const shown = collisions.slice(0, 5).map((key) => `"${key}"`).join(', ');
    const more = collisions.length > 5 ? ` and ${collisions.length - 5} more` : '';
    warnings.push(
      `Two different keys flatten to ${shown}${more}, for example "a.b" next to "a": { "b": ... }. Only the last value of each was kept; turn off flattening to keep both.`,
    );
  }
  const table = header && headers.length > 0 ? [headers, ...rows] : rows;
  const formulaGuard = options.formulaGuard ?? true;
  const csv = stringifyCsv(table, { delimiter: options.delimiter, newline: options.newline, bom: options.bom, formulaGuard });

  if (formulaGuard) {
    const guarded = table.reduce((count, row) => count + row.filter(needsFormulaGuard).length, 0);
    if (guarded > 0) {
      warnings.push(
        `${guarded} cell${guarded === 1 ? '' : 's'} starting with =, +, -, @, a tab or a carriage return got a leading ' so spreadsheets treat ${guarded === 1 ? 'it' : 'them'} as text, not a formula.`,
      );
    }
  }

  return {
    csv,
    headers,
    rows: rows.map((row) => row.map(cellText)),
    warnings,
    format,
  };
}

/**
 * @param {unknown} data
 * @param {number | string} indent 0 for one line, a number of spaces, or "\t".
 */
export function formatJson(data, indent = 2) {
  return JSON.stringify(data, null, indent === 0 ? undefined : indent);
}
