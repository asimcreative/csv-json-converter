/**
 * CSV writer following RFC 4180.
 *
 * Fields are quoted only when needed: when they contain the delimiter, a
 * quote, a line break, or leading or trailing spaces (which many programs
 * would otherwise trim). Quotes inside a field are doubled. Records end
 * with CRLF by default, as the RFC asks.
 *
 * Pure module: no DOM.
 */

/**
 * @typedef {object} WriteOptions
 * @property {string} [delimiter] Default ",".
 * @property {'\r\n' | '\n'} [newline] Default CRLF.
 * @property {boolean} [quoteAll] Quote every field. Default false.
 * @property {boolean} [bom] Start with a UTF-8 byte order mark, which helps
 *   Excel open UTF-8 files correctly. Default false.
 */

/**
 * Turns any value into the text of one CSV cell.
 *
 * @param {unknown} value
 */
export function cellText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * @param {unknown} value
 * @param {string} delimiter
 * @param {boolean} quoteAll
 */
export function escapeField(value, delimiter = ',', quoteAll = false) {
  const text = cellText(value);
  const needsQuotes =
    quoteAll ||
    text.includes(delimiter) ||
    text.includes('"') ||
    text.includes('\n') ||
    text.includes('\r') ||
    /^\s|\s$/.test(text);

  return needsQuotes ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * @param {unknown[][]} rows
 * @param {WriteOptions} [options]
 */
export function stringifyCsv(rows, options = {}) {
  const delimiter = options.delimiter ?? ',';
  const newline = options.newline ?? '\r\n';
  const quoteAll = options.quoteAll ?? false;

  const body = rows
    .map((row) => {
      // A record that is one empty field would read back as a blank line.
      if (row.length === 1 && cellText(row[0]) === '') return '""';
      return row.map((value) => escapeField(value, delimiter, quoteAll)).join(delimiter);
    })
    .join(newline);

  return (options.bom ? '﻿' : '') + body + (rows.length > 0 ? newline : '');
}
