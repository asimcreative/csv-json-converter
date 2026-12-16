import { csvToJson, formatJson, jsonToCsv } from './lib/convert.js';
import { delimiterName } from './lib/delimiter.js';
import { formatBytes, modeForFile, outputFileName } from './lib/files.js';
import { copyText, debounce, el, icon, showToast } from './ui/dom.js';
import { acceptDrops, downloadText, readFile } from './ui/files.js';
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
const swapButton = /** @type {HTMLButtonElement} */ ($('swap'));
const copyButton = /** @type {HTMLButtonElement} */ ($('copy'));
const downloadButton = /** @type {HTMLButtonElement} */ ($('download'));
const fileInput = /** @type {HTMLInputElement} */ ($('file-input'));
const modeRadios = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('input[name="mode"]'));

/** @typedef {'csv2json' | 'json2csv'} Mode */

const SAMPLE_CSV = [
  'id,name,phone,city,joined,active,address.street,address.zip',
  '1,Ayesha Khan,03001234567,Lahore,2024-03-14,true,"House 12, Street 4",54000',
  '2,"Bilal ""Billu"" Ahmed",03219876543,Karachi,2023-11-02,false,"Flat 7, Block B",75500',
  '3,Sana Malik,+923335551234,Islamabad,2025-01-20,TRUE,"Sector F-7/2',
  'near the market",44000',
  '4,Usman Raza,,Peshawar,2022-08-09,null,,25000',
].join('\r\n');

const SAMPLE_JSON = JSON.stringify(
  [
    { id: 1, product: 'Green tea, 100 bags', price: 450, inStock: true, tags: ['tea', 'organic'], supplier: { name: 'Hill Gardens', city: 'Mansehra' } },
    { id: 2, product: '12" cast iron pan', price: 3200.5, inStock: false, tags: ['kitchen'], supplier: { name: 'Steel & Co', city: 'Gujranwala' } },
    { id: 3, product: 'Notebook\nA5, dotted', price: 280, inStock: true, tags: [], supplier: null },
  ],
  null,
  2,
);

const LABELS = {
  csv2json: { input: 'CSV input', output: 'JSON output', placeholder: 'Paste CSV here, or drop a .csv file' },
  json2csv: { input: 'JSON input', output: 'CSV output', placeholder: 'Paste JSON here (an array of objects works best), or drop a .json file' },
};

/**
 * @type {{
 *   mode: Mode,
 *   drafts: Record<Mode, string>,
 *   fileName: string,
 *   fileInfo: string,
 *   output: string,
 *   raw: { text: string, shown: string } | null,
 * }}
 */
const state = {
  mode: 'csv2json',
  drafts: { csv2json: '', json2csv: '' },
  // Textareas turn every CRLF into LF. The exact text is kept here so line
  // endings inside opened files and in the CSV output survive copy and save.
  output: '',
  raw: null,
  // Name and details of the opened file, cleared when the input is replaced.
  fileName: '',
  fileInfo: '',
};

/** @param {string} value */
const delimiterValue = (value) => (value === 'tab' ? '\t' : value);

function readOptions() {
  const data = new FormData(form);
  const checked = (/** @type {string} */ name) =>
    /** @type {HTMLInputElement} */ (form.elements.namedItem(name)).checked;
  const indent = String(data.get('indent'));

  return {
    inDelimiter: delimiterValue(String(data.get('inDelimiter'))),
    outDelimiter: delimiterValue(String(data.get('outDelimiter'))),
    indent: indent === 'tab' ? '\t' : Number(indent),
    newline: /** @type {'\r\n' | '\n'} */ (data.get('newline') === 'lf' ? '\n' : '\r\n'),
    header: checked('header'),
    inferTypes: checked('inferTypes'),
    emptyAsNull: checked('emptyAsNull'),
    unflatten: checked('unflatten'),
    writeHeader: checked('writeHeader'),
    flatten: checked('flatten'),
    bom: checked('bom'),
    formulaGuard: checked('formulaGuard'),
  };
}

/** @param {string} text */
function describe(text) {
  if (text === '') return '';
  const lines = text.split(/\r\n|\n|\r/).length;
  return `${lines.toLocaleString()} line${lines === 1 ? '' : 's'} · ${formatBytes(new Blob([text]).size)}`;
}

/** @param {number} n @param {string} word */
const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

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
  state.output = text;
  output.value = text;
  outputMeta.textContent = text === '' ? 'Nothing to show yet' : describe(text);
  swapButton.disabled = text === '';
  copyButton.disabled = text === '';
  downloadButton.disabled = text === '';
}

function convertCsv(/** @type {string} */ text, /** @type {ReturnType<typeof readOptions>} */ options) {
  const result = csvToJson(text, {
    delimiter: options.inDelimiter,
    header: options.header,
    inferTypes: options.inferTypes,
    emptyAsNull: options.emptyAsNull,
    unflatten: options.unflatten,
  });

  setOutput(formatJson(result.data, options.indent));

  const how = options.inDelimiter === 'auto' ? 'detected' : 'chosen';
  setStatus(
    `Converted ${plural(result.data.length, 'row')} and ${plural(result.headers.length, 'column')}. ` +
      `Delimiter: ${delimiterName(result.delimiter)} (${how}).`,
    result.errors.length > 0 ? 'bad' : 'ok',
  );
  setIssues(result.errors, result.warnings);
  renderTable(tableWrap, previewSub, result.headers, result.rows);
}

function convertJson(/** @type {string} */ text, /** @type {ReturnType<typeof readOptions>} */ options) {
  try {
    const result = jsonToCsv(text, {
      delimiter: options.outDelimiter,
      header: options.writeHeader,
      flatten: options.flatten,
      newline: options.newline,
      formulaGuard: options.formulaGuard,
    });

    // The BOM is added to the downloaded file only, so it never shows up as
    // an invisible character when the output is copied.
    setOutput(result.csv);
    setStatus(`Converted ${plural(result.rows.length, 'row')} and ${plural(result.headers.length, 'column')}.`);
    setIssues([], result.warnings);
    renderTable(tableWrap, previewSub, result.headers, result.rows);
  } catch (error) {
    setOutput('');
    setStatus(`This is not valid JSON: ${/** @type {Error} */ (error).message}`, 'bad');
    setIssues([], []);
    renderTable(tableWrap, previewSub, [], []);
  }
}

/**
 * Puts text in the input, remembering the exact original when the
 * textarea would change its line endings.
 *
 * @param {string} text
 */
function setInput(text) {
  input.value = text;
  state.raw = input.value === text ? null : { text, shown: input.value };
}

/** The input as typed or opened, with original line endings where known. */
function currentInput() {
  if (state.raw && state.raw.shown === input.value) return state.raw.text;
  state.raw = null;
  return input.value;
}

function convert() {
  const text = currentInput();
  state.drafts[state.mode] = text;
  inputMeta.textContent = text === '' ? 'Empty' : [state.fileInfo, describe(text)].filter(Boolean).join(' · ');

  if (text.trim() === '') {
    setOutput('');
    setStatus('');
    setIssues([], []);
    renderTable(tableWrap, previewSub, [], []);
    return;
  }

  const options = readOptions();
  if (state.mode === 'csv2json') convertCsv(text, options);
  else convertJson(text, options);
}

const scheduleConvert = debounce(convert, 180);
// Big inputs wait for a longer pause in typing before converting again.
const scheduleSlowConvert = debounce(convert, 700);
const LARGE_INPUT = 500_000;

/**
 * @param {Mode} mode
 * @param {string} [text] New input; defaults to the draft kept for that mode.
 */
function setMode(mode, text) {
  state.mode = mode;
  modeRadios.forEach((radio) => {
    radio.checked = radio.value === mode;
  });
  form.querySelectorAll('.option-group').forEach((group) => {
    /** @type {HTMLElement} */ (group).hidden = /** @type {HTMLElement} */ (group).dataset.mode !== mode;
  });

  const labels = LABELS[mode];
  $('input-label').textContent = labels.input;
  $('output-label').textContent = labels.output;
  input.placeholder = labels.placeholder;
  setInput(text ?? state.drafts[mode]);
  scheduleConvert.flush();
}

/** Forgets the opened file once the input no longer comes from it. */
function forgetFile() {
  state.fileName = '';
  state.fileInfo = '';
}

/** @param {File} file */
async function openFile(file) {
  try {
    const { name, text, encoding, size } = await readFile(file);
    state.fileName = name;
    state.fileInfo = `${name} · ${encoding}`;
    setMode(modeForFile(name, text), text);
    showToast(`Opened ${name} (${formatBytes(size)})`);
  } catch {
    showToast('That file could not be read.', 'bad');
  }
}

input.addEventListener('input', () => {
  if (state.fileName !== '' && input.value === '') forgetFile();
  if (input.value.length > LARGE_INPUT) scheduleSlowConvert();
  else scheduleConvert();
});

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) openFile(file);
  fileInput.value = '';
});

acceptDrops($('drop-zone'), openFile);

copyButton.addEventListener('click', async () => {
  const copied = await copyText(state.output);
  showToast(copied ? 'Copied to the clipboard' : 'Copy failed. Select the output and copy it by hand.', copied ? 'ok' : 'bad');
});

downloadButton.addEventListener('click', () => {
  const options = readOptions();
  let name = outputFileName(state.fileName, state.mode);
  if (state.mode === 'csv2json') {
    downloadText(state.output, name, 'application/json');
  } else {
    if (options.outDelimiter === '\t') name = name.replace(/\.csv$/, '.tsv');
    downloadText((options.bom ? '\uFEFF' : '') + state.output, name, 'text/csv;charset=utf-8');
  }
  showToast(`Saved ${name}`);
});

form.addEventListener('change', () => {
  const infer = /** @type {HTMLInputElement} */ (form.elements.namedItem('inferTypes'));
  const emptyAsNull = /** @type {HTMLInputElement} */ (form.elements.namedItem('emptyAsNull'));
  emptyAsNull.disabled = !infer.checked;
  if (!infer.checked) emptyAsNull.checked = false;
  scheduleConvert.flush();
});

form.addEventListener('submit', (event) => event.preventDefault());

modeRadios.forEach((radio) => {
  radio.addEventListener('change', () => {
    if (!radio.checked) return;
    forgetFile();
    setMode(/** @type {Mode} */ (radio.value));
  });
});

swapButton.addEventListener('click', () => {
  const next = state.mode === 'csv2json' ? 'json2csv' : 'csv2json';
  // The output came from the opened file, so keep its name for the next download.
  if (state.fileName !== '') state.fileName = outputFileName(state.fileName, state.mode);
  state.fileInfo = '';
  setMode(next, state.output);
  input.focus();
});

$('sample').addEventListener('click', () => {
  forgetFile();
  setInput(state.mode === 'csv2json' ? SAMPLE_CSV : SAMPLE_JSON);
  scheduleConvert.flush();
});

$('clear').addEventListener('click', () => {
  forgetFile();
  setInput('');
  scheduleConvert.flush();
  input.focus();
});

convert();
