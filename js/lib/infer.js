/**
 * Type inference for CSV cells.
 *
 * CSV has no types, so every cell is text. With inference on, a cell is
 * turned into a JSON number, boolean or null only when that is lossless
 * and unambiguous:
 *
 * - Numbers must look like JSON numbers: "42", "-3.5", "1e6". Anything with
 *   a leading zero ("007", "03001234567"), a plus sign ("+923001234567"),
 *   thousands separators ("1,000"), or more digits than a double can hold
 *   exactly (long IDs, card numbers) stays a string, so phone numbers,
 *   postcodes and account numbers are never mangled.
 * - "true" and "false" in any letter case become booleans.
 * - "null" in any letter case becomes null. Empty cells stay "" unless
 *   `emptyAsNull` is set.
 *
 * Pure module: no DOM.
 */

/**
 * @typedef {object} InferOptions
 * @property {boolean} [emptyAsNull] Turn empty cells into null. Default false.
 */

const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const MAX_SIGNIFICANT_DIGITS = 15;

/**
 * Counts significant digits in a numeric string that already matched NUMBER.
 *
 * @param {string} text
 */
function significantDigits(text) {
  const mantissa = text.replace(/^-/, '').replace(/[eE].*$/, '');
  const digits = mantissa.replace('.', '').replace(/^0+/, '');
  // Trailing zeros after the point carry no precision; integer zeros do.
  const trimmed = mantissa.includes('.') ? digits.replace(/0+$/, '') : digits;
  return trimmed.length;
}

/**
 * @param {string} text
 * @returns {number | undefined} The number, or undefined when the text
 *   should stay a string.
 */
export function toNumber(text) {
  if (!NUMBER.test(text)) return undefined;
  if (significantDigits(text) > MAX_SIGNIFICANT_DIGITS) return undefined;

  const value = Number(text);
  if (!Number.isFinite(value)) return undefined;
  if (Object.is(value, -0)) return undefined; // "-0" would print as 0
  if (Number.isInteger(value) && !Number.isSafeInteger(value) && !/[.eE]/.test(text)) return undefined;
  return value;
}

/**
 * @param {string} text
 * @param {InferOptions} [options]
 * @returns {string | number | boolean | null}
 */
export function inferValue(text, options = {}) {
  if (text === '') return options.emptyAsNull ? null : '';

  const lower = text.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (lower === 'null') return null;

  const number = toNumber(text);
  return number === undefined ? text : number;
}
