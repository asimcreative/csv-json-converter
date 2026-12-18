/**
 * Flatten nested JSON into dot-separated keys and back.
 *
 *   { user: { name: "Ali", tags: ["a", "b"] } }
 *   <=> { "user.name": "Ali", "user.tags.0": "a", "user.tags.1": "b" }
 *
 * Array items use their index as the key segment. On the way back, a
 * container whose child keys are all whole numbers (0, 1, 2...) becomes an
 * array; anything else becomes an object. Empty objects and arrays are kept
 * as values so they are not lost.
 *
 * Keys are written with Object.defineProperty, so a key such as
 * "__proto__.polluted" creates a plain property and never touches the
 * prototype chain.
 *
 * Pure module: no DOM.
 */

/**
 * @typedef {object} FlattenOptions
 * @property {string} [separator] Default ".".
 * @property {string[]} [collisions] Collects keys that two different paths
 *   flatten to, for example a literal "a.b" key next to { a: { b } }. Only
 *   the last value of such a key is kept.
 */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
export function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * @param {Record<string, unknown> | unknown[]} target
 * @param {string} key
 * @param {unknown} value
 */
function define(target, key, value) {
  Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
}

/**
 * @param {unknown} value
 * @param {FlattenOptions} [options]
 * @returns {Record<string, unknown>}
 */
export function flatten(value, options = {}) {
  const separator = options.separator ?? '.';
  const collisions = options.collisions;
  /** @type {Record<string, unknown>} */
  const out = {};

  /**
   * @param {string} key
   * @param {unknown} value
   */
  const put = (key, value) => {
    if (collisions && Object.hasOwn(out, key) && !collisions.includes(key)) collisions.push(key);
    define(out, key, value);
  };

  /**
   * @param {unknown} node
   * @param {string} prefix
   */
  const walk = (node, prefix) => {
    const isArray = Array.isArray(node);
    if (!isArray && !isPlainObject(node)) {
      put(prefix, node);
      return;
    }

    const keys = isArray ? node.map((_, index) => String(index)) : Object.keys(node);
    if (keys.length === 0) {
      if (prefix !== '') put(prefix, isArray ? [] : {});
      return;
    }

    for (const key of keys) {
      const child = isArray ? node[Number(key)] : /** @type {Record<string, unknown>} */ (node)[key];
      walk(child, prefix === '' ? key : prefix + separator + key);
    }
  };

  if (Array.isArray(value) || isPlainObject(value)) walk(value, '');
  else define(out, 'value', value);

  return out;
}

const INDEX = /^(?:0|[1-9]\d*)$/;

/**
 * @typedef {object} UnflattenOptions
 * @property {string} [separator] Default ".".
 * @property {string[]} [warnings] Collects messages about keys that clash,
 *   for example "a" holding a value while "a.b" also exists.
 */

/**
 * @param {Record<string, unknown>} flat
 * @param {UnflattenOptions} [options]
 * @returns {Record<string, unknown>}
 */
export function unflatten(flat, options = {}) {
  const separator = options.separator ?? '.';
  const warnings = options.warnings;

  // Build a tree of plain objects first, then turn index-only objects into
  // arrays. Deciding at the end keeps key order and copes with any order of
  // input keys.
  /** @type {Record<string, unknown>} */
  const root = {};
  /** @type {WeakSet<object>} */
  const containers = new WeakSet([root]);

  for (const [key, value] of Object.entries(flat)) {
    const path = separator === '' ? [key] : key.split(separator);
    // An empty segment ("a..b", ".a", "a.") means the key was not made by
    // flatten, so keep it whole rather than guess.
    const segments = path.some((part) => part === '') ? [key] : path;

    /** @type {Record<string, unknown>} */
    let node = root;
    let clash = false;

    for (let i = 0; i < segments.length - 1; i++) {
      const part = segments[i];
      const existing = Object.hasOwn(node, part) ? node[part] : undefined;

      if (existing === undefined) {
        const child = {};
        containers.add(child);
        define(node, part, child);
        node = child;
      } else if (typeof existing === 'object' && existing !== null && containers.has(existing)) {
        node = /** @type {Record<string, unknown>} */ (existing);
      } else {
        clash = true;
        break;
      }
    }

    const last = segments[segments.length - 1];
    if (!clash && Object.hasOwn(node, last) && containers.has(/** @type {object} */ (node[last]))) clash = true;

    if (clash) {
      warnings?.push(`"${key}" clashes with another column and was skipped.`);
      continue;
    }

    define(node, last, value);
  }

  // The root stays an object: each CSV row is a record, even when its
  // column names happen to be numbers.
  for (const key of Object.keys(root)) define(root, key, toArrays(root[key], containers));
  return root;
}

/**
 * @param {unknown} node
 * @param {WeakSet<object>} containers
 * @returns {unknown}
 */
function toArrays(node, containers) {
  if (typeof node !== 'object' || node === null || !containers.has(node)) return node;

  const record = /** @type {Record<string, unknown>} */ (node);
  const keys = Object.keys(record);
  for (const key of keys) define(record, key, toArrays(record[key], containers));

  const isList =
    keys.length > 0 &&
    keys.every((key) => INDEX.test(key)) &&
    // Refuse to build a huge, mostly empty array from a key like "a.99999".
    keys.reduce((max, key) => Math.max(max, Number(key)), 0) < keys.length * 2 + 16;

  if (isList) {
    const array = [];
    for (const key of keys) array[Number(key)] = record[key];
    // Holes (a missing index) become null so the JSON stays valid and dense.
    for (let i = 0; i < array.length; i++) if (!(i in array)) array[i] = null;
    return array;
  }

  return record;
}
