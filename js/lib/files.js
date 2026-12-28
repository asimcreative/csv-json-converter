/**
 * File helpers that do not need the DOM: decoding bytes, picking the
 * conversion direction from a file name and naming the download.
 */

/** @typedef {'csv2json' | 'json2csv'} Mode */

const JSON_EXTENSIONS = new Set(['json', 'ndjson', 'jsonl', 'geojson']);
const CSV_EXTENSIONS = new Set(['csv', 'tsv', 'tab', 'psv']);

/**
 * @param {string} name
 * @returns {string} Lower-case extension without the dot, or "".
 */
export function extension(name) {
  const match = /\.([^./\\]+)$/.exec(name);
  return match ? match[1].toLowerCase() : '';
}

/**
 * Chooses the conversion for an opened file: by extension when it is
 * clear, otherwise by whether the text looks like JSON.
 *
 * @param {string} name
 * @param {string} text
 * @returns {Mode}
 */
export function modeForFile(name, text) {
  const ext = extension(name);
  if (JSON_EXTENSIONS.has(ext)) return 'json2csv';
  if (CSV_EXTENSIONS.has(ext)) return 'csv2json';
  const first = text.replace(/^﻿/, '').trimStart()[0];
  return first === '[' || first === '{' ? 'json2csv' : 'csv2json';
}

/**
 * Name for the converted file: the input name with the new extension.
 *
 * @param {string} inputName May be "" when the data was pasted.
 * @param {Mode} mode
 */
export function outputFileName(inputName, mode) {
  const ext = mode === 'csv2json' ? 'json' : 'csv';
  const base = inputName
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '-')
    .trim();
  return `${base === '' || base === '.' ? 'data' : base}.${ext}`;
}

/**
 * @param {number} bytes
 */
export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  // Just under 1 MB rounds to 1024.0 KB: show it as 1.00 MB instead.
  if (bytes < 1024 * 1024 && (bytes / 1024).toFixed(1) !== '1024.0') return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/**
 * Decodes file bytes to text. Honours UTF-8 and UTF-16 byte order marks
 * (Excel's "Unicode Text" export is UTF-16), reads UTF-8 by default and
 * falls back to Windows-1252 for older single-byte exports that are not
 * valid UTF-8.
 *
 * @param {Uint8Array} bytes
 * @returns {{ text: string, encoding: string }}
 */
export function decodeText(bytes) {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'UTF-8' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'UTF-16 LE' };
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'UTF-16 BE' };
  }

  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'UTF-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), encoding: 'Windows-1252' };
  }
}
