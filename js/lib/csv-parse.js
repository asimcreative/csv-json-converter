/**
 * CSV parser following RFC 4180, with the leniency real files need.
 *
 * - Fields are split on a delimiter (comma by default) and records on
 *   CRLF, LF or a lone CR.
 * - A field that starts with a double quote is quoted: it may contain
 *   delimiters, line breaks and doubled quotes ("") that stand for one quote.
 * - A UTF-8 byte order mark at the start is dropped.
 * - A final line break does not create an extra empty record.
 * - Blank lines are skipped unless `skipEmptyLines` is false.
 *
 * Malformed input never throws. Problems such as an unclosed quote are
 * collected in `errors` and parsing carries on with a best guess, so a
 * single stray quote does not lose the rest of the file.
 *
 * Pure module: no DOM, safe to import from Node for tests.
 */

/**
 * @typedef {object} ParseOptions
 * @property {string} [delimiter] Field separator, one character. Default ",".
 * @property {boolean} [skipEmptyLines] Skip lines with nothing on them. Default true.
 */

/**
 * @typedef {object} ParseIssue
 * @property {number} row 1-based record number where the problem starts.
 * @property {number} line 1-based physical line where the problem starts.
 * @property {string} message
 */

/**
 * @typedef {object} ParseResult
 * @property {string[][]} rows
 * @property {ParseIssue[]} errors
 */

const QUOTE = '"';
const Q = 34;
const LF = 10;
const CR = 13;

/**
 * @param {string} text
 * @param {number} from
 * @param {number} to
 */
function countLineBreaks(text, from, to) {
  let count = 0;
  for (let i = from; i < to; i++) {
    const code = text.charCodeAt(i);
    if (code === 10) count++;
    else if (code === 13 && text.charCodeAt(i + 1) !== 10) count++;
  }
  return count;
}

/**
 * Removes a leading UTF-8 byte order mark.
 *
 * @param {string} text
 */
export function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * @param {string} input
 * @param {ParseOptions} [options]
 * @returns {ParseResult}
 */
export function parseCsv(input, options = {}) {
  const delimiter = options.delimiter ?? ',';
  const skipEmptyLines = options.skipEmptyLines ?? true;

  if (typeof delimiter !== 'string' || delimiter.length !== 1) {
    throw new TypeError('The delimiter must be a single character.');
  }
  if (delimiter === QUOTE || delimiter === '\n' || delimiter === '\r') {
    throw new TypeError('The delimiter cannot be a quote or a line break.');
  }

  const text = stripBom(String(input ?? ''));
  const length = text.length;

  /** @type {string[][]} */
  const rows = [];
  /** @type {ParseIssue[]} */
  const errors = [];

  /** @type {string[]} */
  let row = [];
  let field = '';
  let fieldWasQuoted = false;
  let rowHadQuote = false;
  let line = 1;
  let i = 0;

  const endField = () => {
    row.push(field);
    field = '';
    fieldWasQuoted = false;
  };

  const endRow = () => {
    endField();
    const blank = row.length === 1 && row[0] === '' && !rowHadQuote;
    if (!(blank && skipEmptyLines)) rows.push(row);
    row = [];
    rowHadQuote = false;
  };

  // Character codes are compared instead of one-character strings: it is
  // noticeably faster on multi-megabyte files.
  const D = delimiter.charCodeAt(0);

  while (i < length) {
    const ch = text.charCodeAt(i);
    const atFieldStart = field === '' && !fieldWasQuoted;

    if (ch === Q && atFieldStart) {
      // Quoted field: read up to the closing quote, unescaping "" pairs.
      fieldWasQuoted = true;
      rowHadQuote = true;
      const startLine = line;
      let closed = false;
      i++;

      while (i < length) {
        const next = text.indexOf(QUOTE, i);
        if (next === -1) {
          field += text.slice(i);
          line += countLineBreaks(text, i, length);
          i = length;
          break;
        }

        field += text.slice(i, next);
        line += countLineBreaks(text, i, next);

        if (text.charCodeAt(next + 1) === Q) {
          field += QUOTE;
          i = next + 2;
          continue;
        }

        i = next + 1;
        closed = true;
        break;
      }

      if (!closed) {
        errors.push({ row: rows.length + 1, line: startLine, message: 'A quoted field is never closed.' });
        continue;
      }

      const after = text.charCodeAt(i);
      if (i < length && after !== D && after !== LF && after !== CR) {
        errors.push({
          row: rows.length + 1,
          line,
          message: 'Unexpected text after a closing quote. It was kept as part of the field.',
        });
        // Fall through to the unquoted reader, which appends to `field`.
      }
      continue;
    }

    if (ch === D) {
      endField();
      i++;
      continue;
    }

    if (ch === LF || ch === CR) {
      endRow();
      i += ch === CR && text.charCodeAt(i + 1) === LF ? 2 : 1;
      line++;
      continue;
    }

    // Unquoted run: take everything up to the next delimiter or line break.
    // A quote in the middle of an unquoted field is kept as a literal.
    let end = i + 1;
    while (end < length) {
      const c = text.charCodeAt(end);
      if (c === D || c === LF || c === CR) break;
      end++;
    }
    field += text.slice(i, end);
    i = end;
  }

  // Last record without a trailing line break.
  if (field !== '' || fieldWasQuoted || row.length > 0) endRow();

  return { rows, errors };
}
