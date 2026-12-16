import { el } from './dom.js';

/**
 * Table preview with a sticky header row and a sticky row-number column.
 * Only the first MAX_ROWS rows are drawn so huge files stay responsive;
 * the conversion itself always covers every row.
 */

export const MAX_ROWS = 500;

/**
 * @param {HTMLElement} wrap The scroll container.
 * @param {HTMLElement} caption Text under the heading that sums up the table.
 * @param {string[]} headers
 * @param {string[][]} rows
 */
export function renderTable(wrap, caption, headers, rows) {
  if (headers.length === 0 && rows.length === 0) {
    wrap.replaceChildren(el('p', { class: 'table-empty', text: 'Paste some data above to see it here.' }));
    caption.textContent = 'Your data as rows and columns, so you can check it before you download.';
    return;
  }

  const shown = rows.slice(0, MAX_ROWS);
  const width = Math.max(headers.length, ...shown.map((row) => row.length));

  const headRow = el('tr', {}, el('th', { class: 'row-num', scope: 'col' }, el('span', { class: 'sr-only', text: 'Row' }), '#'));
  for (let i = 0; i < width; i++) {
    headRow.append(el('th', { scope: 'col', text: headers[i] ?? `column_${i + 1}` }));
  }

  const body = document.createDocumentFragment();
  shown.forEach((row, index) => {
    const tr = el('tr', {}, el('th', { class: 'row-num', scope: 'row', text: String(index + 1) }));
    for (let i = 0; i < width; i++) {
      const value = row[i];
      tr.append(value === undefined || value === '' ? el('td', { class: 'is-empty', text: '' }) : el('td', { text: value }));
    }
    body.append(tr);
  });

  const table = el('table', { class: 'data-table' }, el('thead', {}, headRow), el('tbody', {}, body));
  wrap.replaceChildren(table);
  wrap.scrollTop = 0;
  wrap.scrollLeft = 0;

  const columns = `${width} column${width === 1 ? '' : 's'}`;
  caption.textContent =
    rows.length > MAX_ROWS
      ? `Showing the first ${MAX_ROWS.toLocaleString()} of ${rows.length.toLocaleString()} rows, ${columns}. Copy and download include every row.`
      : `${rows.length.toLocaleString()} row${rows.length === 1 ? '' : 's'}, ${columns}.`;
}
