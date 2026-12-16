import { parseCsv } from './csv-parse.js';

/**
 * Delimiter auto-detection for comma, semicolon, tab and pipe.
 *
 * Each candidate parses a sample of the text (quote-aware, so delimiters
 * inside quoted fields do not count). The winner is the candidate that
 * splits the most rows into the same number of fields, preferring more
 * fields on a tie. Text that no candidate splits falls back to comma.
 */

/** @typedef {',' | ';' | '\t' | '|'} Delimiter */

/** @type {readonly Delimiter[]} */
export const DELIMITERS = Object.freeze([',', ';', '\t', '|']);

/** @type {Readonly<Record<Delimiter, string>>} */
export const DELIMITER_NAMES = Object.freeze({
  ',': 'comma',
  ';': 'semicolon',
  '\t': 'tab',
  '|': 'pipe',
});

const SAMPLE_CHARS = 64 * 1024;
const SAMPLE_ROWS = 50;

/**
 * @param {number[]} values
 * @returns {{ value: number, count: number }}
 */
function mode(values) {
  /** @type {Map<number, number>} */
  const counts = new Map();
  let best = { value: 0, count: 0 };
  for (const value of values) {
    const count = (counts.get(value) ?? 0) + 1;
    counts.set(value, count);
    if (count > best.count || (count === best.count && value > best.value)) best = { value, count };
  }
  return best;
}

/**
 * Scores one candidate on the sample.
 *
 * @param {string} sample
 * @param {Delimiter} delimiter
 * @param {boolean} truncated The sample was cut, so its last row may be partial.
 */
export function scoreDelimiter(sample, delimiter, truncated = false) {
  let { rows } = parseCsv(sample, { delimiter });
  if (truncated && rows.length > 1) rows = rows.slice(0, -1);
  rows = rows.slice(0, SAMPLE_ROWS);

  if (rows.length === 0) return { delimiter, fields: 0, consistency: 0 };

  const widths = rows.map((row) => row.length);
  const { value: fields, count } = mode(widths);
  return { delimiter, fields, consistency: fields > 1 ? count / rows.length : 0 };
}

/**
 * Guesses the delimiter of a CSV text.
 *
 * @param {string} text
 * @returns {Delimiter}
 */
export function detectDelimiter(text) {
  const source = String(text ?? '');
  const truncated = source.length > SAMPLE_CHARS;
  const sample = truncated ? source.slice(0, SAMPLE_CHARS) : source;

  let best = { delimiter: /** @type {Delimiter} */ (','), fields: 0, consistency: 0 };

  for (const delimiter of DELIMITERS) {
    const score = scoreDelimiter(sample, delimiter, truncated);
    if (score.consistency === 0) continue;

    const better =
      score.consistency > best.consistency + 1e-9 ||
      (Math.abs(score.consistency - best.consistency) <= 1e-9 && score.fields > best.fields);

    if (better) best = score;
  }

  return best.delimiter;
}

/**
 * Human name for a delimiter, for status messages.
 *
 * @param {string} delimiter
 */
export function delimiterName(delimiter) {
  return DELIMITER_NAMES[/** @type {Delimiter} */ (delimiter)] ?? `"${delimiter}"`;
}
