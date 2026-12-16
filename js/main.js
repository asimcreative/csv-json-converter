import { csvToJson, formatJson } from './lib/convert.js';
import { delimiterName } from './lib/delimiter.js';
import { debounce, el, icon } from './ui/dom.js';
import { renderTable } from './ui/table.js';
import { initTheme } from './ui/theme.js';

initTheme(/** @type {HTMLButtonElement | null} */ (document.getElementById('theme-toggle')));

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

const form = /** @type {HTMLFormElement} */ ($('options'));
const input = /** @type {HTMLTextAreaElement} */ ($('input'));
const output = /** @type {HTMLTextAreaElement} */ ($('output'));
const status = $('status');
const issues = $('issues');
const inputMeta = $('input-meta');
const outputMeta = $('output-meta');
const tableWrap = $('table-wrap');
const previewSub = $('preview-sub');

const SAMPLE_CSV = [
  'id,name,phone,city,joined,active,address.street,address.zip',
  '1,Ayesha Khan,03001234567,Lahore,2024-03-14,true,"House 12, Street 4",54000',
  '2,"Bilal ""Billu"" Ahmed",03219876543,Karachi,2023-11-02,false,"Flat 7, Block B",75500',
  '3,Sana Malik,+923335551234,Islamabad,2025-01-20,TRUE,"Sector F-7/2',
  'near the market",44000',
  '4,Usman Raza,,Peshawar,2022-08-09,null,,25000',
].join('\r\n');

/**
 * @typedef {object} Options
 * @property {string} inDelimiter
 * @property {number | string} indent
 * @property {boolean} header
 * @property {boolean} inferTypes
 * @property {boolean} emptyAsNull
 * @property {boolean} unflatten
 */

/** @returns {Options} */
function readOptions() {
  const data = new FormData(form);
  const checked = (/** @type {string} */ name) =>
    /** @type {HTMLInputElement} */ (form.elements.namedItem(name)).checked;
  const indent = String(data.get('indent'));
  const delimiter = String(data.get('inDelimiter'));

  return {
    inDelimiter: delimiter === 'tab' ? '\t' : delimiter,
    indent: indent === 'tab' ? '\t' : Number(indent),
    header: checked('header'),
    inferTypes: checked('inferTypes'),
    emptyAsNull: checked('emptyAsNull'),
    unflatten: checked('unflatten'),
  };
}

/** @param {number} bytes */
function size(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/** @param {string} text */
function describe(text) {
  if (text === '') return '';
  const lines = text.split(/\r\n|\n|\r/).length;
  return `${lines.toLocaleString()} line${lines === 1 ? '' : 's'} · ${size(new Blob([text]).size)}`;
}

/**
 * @param {string} message
 * @param {'ok' | 'bad' | 'info'} [tone]
 */
function setStatus(message, tone = 'ok') {
  status.classList.toggle('is-bad', tone === 'bad');
  if (message === '') {
    status.replaceChildren();
    return;
  }
  status.replaceChildren(icon(tone === 'bad' ? 'alert' : tone === 'info' ? 'info' : 'check'), el('span', { text: message }));
}

/**
 * @param {{ line?: number, message: string }[]} errors
 * @param {string[]} warnings
 */
function setIssues(errors, warnings) {
  const items = [
    ...errors.map((error) =>
      el('li', {}, icon('alert'), el('span', { text: error.line ? `Line ${error.line}: ${error.message}` : error.message })),
    ),
    ...warnings.map((warning) => el('li', { class: 'is-warn' }, icon('info'), el('span', { text: warning }))),
  ];
  issues.replaceChildren(...items);
}

/** @param {string} text */
function setOutput(text) {
  output.value = text;
  outputMeta.textContent = text === '' ? 'Nothing to show yet' : describe(text);
}

function convert() {
  const text = input.value;
  const options = readOptions();
  inputMeta.textContent = text === '' ? 'Empty' : describe(text);

  if (text.trim() === '') {
    setOutput('');
    setStatus('');
    setIssues([], []);
    renderTable(tableWrap, previewSub, [], []);
    return;
  }

  const result = csvToJson(text, {
    delimiter: options.inDelimiter,
    header: options.header,
    inferTypes: options.inferTypes,
    emptyAsNull: options.emptyAsNull,
    unflatten: options.unflatten,
  });

  setOutput(formatJson(result.data, options.indent));

  const rows = result.data.length;
  const columns = result.headers.length;
  const how = options.inDelimiter === 'auto' ? 'detected' : 'chosen';
  setStatus(
    `Converted ${rows.toLocaleString()} row${rows === 1 ? '' : 's'} and ${columns} column${columns === 1 ? '' : 's'}. ` +
      `Delimiter: ${delimiterName(result.delimiter)} (${how}).`,
    result.errors.length > 0 ? 'bad' : 'ok',
  );
  setIssues(result.errors, result.warnings);
  renderTable(tableWrap, previewSub, result.headers, result.rows);
}

const scheduleConvert = debounce(convert, 180);

input.addEventListener('input', () => scheduleConvert());

form.addEventListener('change', () => {
  const infer = /** @type {HTMLInputElement} */ (form.elements.namedItem('inferTypes'));
  const emptyAsNull = /** @type {HTMLInputElement} */ (form.elements.namedItem('emptyAsNull'));
  emptyAsNull.disabled = !infer.checked;
  if (!infer.checked) emptyAsNull.checked = false;
  scheduleConvert.flush();
});

form.addEventListener('submit', (event) => event.preventDefault());

$('sample').addEventListener('click', () => {
  input.value = SAMPLE_CSV;
  scheduleConvert.flush();
});

$('clear').addEventListener('click', () => {
  input.value = '';
  scheduleConvert.flush();
  input.focus();
});

convert();
