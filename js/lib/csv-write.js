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
 * @property {boolean} [formulaGuard] Protect against spreadsheet formulas:
 *   see guardFormula. Default true.
 */

/** First characters that make Excel, LibreOffice or Google Sheets read a cell as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;

/** A plain decimal number such as -5, +3.5 or 1e3, which a spreadsheet reads as a number, never as a formula. */
const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * True when a value would be read as a formula by a spreadsheet and so
 * needs guarding. Only strings are checked: a JSON number such as -5 is
 * real data and is written as it is. A string that is just a plain number
 * ("-5", "+923001234567") is left alone too, because it cannot run
 * anything. Every other string starting with =, +, -, @, a tab or a
 * carriage return needs a guard.
 *
 * @param {unknown} value
 */
export function needsFormulaGuard(value) {
  return typeof value === 'string' && FORMULA_START.test(value) && !PLAIN_NUMBER.test(value);
}

/**
 * Guards against spreadsheet formula injection (also called CSV injection)
 * by putting a single quote in front of a string that needsFormulaGuard.
 * Spreadsheets then read the cell as text instead of running it. The quote
 * is part of the cell, so other programs reading the file will see it.
 *
 * @param {unknown} value
 */
export function guardFormula(value) {
  return needsFormulaGuard(value) ? `'${value}` : value;
}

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
  const guard = options.formulaGuard ?? true;

  // Same rule as parseCsv, so a file this writes can always be read back.
  if (typeof delimiter !== 'string' || delimiter.length !== 1) {
    throw new TypeError('The delimiter must be a single character.');
  }
  if (delimiter === '"' || delimiter === '\n' || delimiter === '\r') {
    throw new TypeError('The delimiter cannot be a quote or a line break.');
  }

  const body = rows
    .map((row) => {
      // A record that is one empty field would read back as a blank line.
      if (row.length === 1 && cellText(row[0]) === '') return '""';
      return row.map((value) => escapeField(guard ? guardFormula(value) : value, delimiter, quoteAll)).join(delimiter);
    })
    .join(newline);

  return (options.bom ? '﻿' : '') + body + (rows.length > 0 ? newline : '');
}
