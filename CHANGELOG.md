# Changelog

All notable changes to this project are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project follows [Semantic Versioning](https://semver.org/).

## Unreleased

### Fixed

- File sizes just under 1 MB, such as 1,048,575 bytes, showed as `1024.0 KB`. They now show as `1.00 MB`.
- `stringifyCsv` and `jsonToCsv` now throw a `TypeError` for a delimiter that is empty, longer than one character, a quote or a line break, as `parseCsv` already did. Before, they wrote a file that could not be read back. The page only offers valid delimiters, so it is not affected.

## 1.1.0 - 2026-12-21

### Added

- A first line such as `sep=;`, which some programs write to tell Excel the delimiter, is now read as that instruction. Before, it became the header row and the real column names became data.

### Fixed

- JSON to CSV no longer drops a value silently when two different keys flatten to the same column (a literal `"a.b"` key next to `"a": { "b": ... }`). The output panel now warns and names the column; turning off flattening keeps both values.
- JSON to CSV rounded whole numbers with more than about 16 digits, such as 64-bit database IDs: `12345678901234567890` was written as `12345678901234567000`. Every digit is now kept. In `parseJson()` such numbers come back as strings.

## 1.0.1 - 2026-12-16

### Security

- JSON to CSV now guards against spreadsheet formula injection, on by default with a visible *Protect against spreadsheet formulas* option. Text cells (header names included) starting with `=`, `+`, `-`, `@`, a tab or a carriage return get a leading `'`. JSON numbers and strings that are just a plain number, such as `-5`, are left alone. The output panel says how many cells were changed. `stringifyCsv` and `jsonToCsv` take a `formulaGuard` option (default `true`).

## 1.0.0 - 2026-12-16

First public release.

### Added

- RFC 4180 CSV parser: quoted fields, doubled quotes, delimiters and line breaks inside cells, CRLF / LF / CR line endings, UTF-8 byte order mark, and line-numbered reports for malformed input.
- Delimiter auto-detection for comma, semicolon, tab and pipe.
- CSV writer with minimal quoting, CRLF or LF line endings and an optional byte order mark for Excel.
- CSV to JSON with a header toggle, unique column names, optional type inference (numbers, booleans, null) that keeps leading-zero values as strings, and optional unflattening of dot-key columns.
- JSON to CSV for arrays of objects, single objects, arrays of arrays, plain values and newline-delimited JSON, with optional flattening of nested objects to dot keys.
- Table preview with a sticky header and row numbers.
- Open and drop files (UTF-8, UTF-16 and Windows-1252), copy the result and download it with a matching file name.
- Dark and light themes, keyboard support, screen reader announcements and reduced-motion support.
- How-to-use guide, FAQ and social preview tags.
- Unit tests for all parsing and conversion logic with `node:test`.
