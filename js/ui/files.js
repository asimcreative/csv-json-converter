import { decodeText } from '../lib/files.js';

/**
 * Opening, dropping and saving files. Files are read with the File API in
 * this tab and saved through a temporary object URL; nothing is uploaded.
 */

/**
 * @param {File} file
 * @returns {Promise<{ name: string, text: string, encoding: string, size: number }>}
 */
export async function readFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { text, encoding } = decodeText(bytes);
  return { name: file.name, text, encoding, size: file.size };
}

/**
 * Makes an element accept dropped files. Adds `is-dragging` while a file
 * is held over it.
 *
 * @param {HTMLElement} zone
 * @param {(file: File) => void} onFile
 */
export function acceptDrops(zone, onFile) {
  let depth = 0;

  const hasFiles = (/** @type {DragEvent} */ event) =>
    Array.from(event.dataTransfer?.types ?? []).includes('Files');

  zone.addEventListener('dragenter', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth++;
    zone.classList.add('is-dragging');
  });

  zone.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });

  zone.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) zone.classList.remove('is-dragging');
  });

  zone.addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth = 0;
    zone.classList.remove('is-dragging');
    const file = event.dataTransfer?.files[0];
    if (file) onFile(file);
  });

  // A file dropped beside the zone would otherwise replace the page.
  window.addEventListener('dragover', (event) => {
    if (hasFiles(event)) event.preventDefault();
  });
  window.addEventListener('drop', (event) => {
    if (hasFiles(event)) event.preventDefault();
  });
}

/**
 * @param {string} text
 * @param {string} name
 * @param {string} type MIME type.
 */
export function downloadText(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
