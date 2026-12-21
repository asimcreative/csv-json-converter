# CSV to JSON Converter: free online CSV to JSON and JSON to CSV converter

CSV to JSON Converter is a free, open-source online tool for developers, analysts and store owners that converts CSV to JSON and JSON to CSV in the browser, with a hand-written RFC 4180 parser that gets quotes, line breaks inside cells, semicolon files and leading-zero phone numbers right. It is built by [Muhammad Asim Saleem](https://www.asimsaleem.dev), and nothing you convert is uploaded.

**Live tool: [asimcreative.github.io/csv-json-converter](https://asimcreative.github.io/csv-json-converter/)** · **Run locally:** `git clone https://github.com/asimcreative/csv-json-converter.git && cd csv-json-converter && npx serve .`

[![CI](https://github.com/asimcreative/csv-json-converter/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/csv-json-converter/actions/workflows/ci.yml) ![MIT License](https://img.shields.io/badge/license-MIT-00a67d) ![No dependencies](https://img.shields.io/badge/dependencies-0-00a67d) ![Works offline](https://img.shields.io/badge/works-offline-00a67d)

![CSV to JSON Converter: a CSV file with quoted cells on the left and the converted JSON on the right](docs/screenshot.png)

## Why another converter?

Most online converters either upload your file to a server or split lines on commas and break the moment a cell contains `"Khan, Imran"` or a line break. This one runs entirely in your browser and follows the CSV spec, so customer lists, order exports and spreadsheets come out the way they went in.

## Features

- **RFC 4180 parser, written from scratch and tested**: quoted fields, doubled quotes (`""`), delimiters and line breaks inside cells, CRLF / LF / CR line endings, UTF-8 byte order mark. Broken input (an unclosed quote, text after a closing quote) is reported with its line number instead of failing silently.
- **Delimiter auto-detect** for comma, semicolon, tab and pipe, ignoring delimiters inside quotes. A first line such as `sep=;` (an instruction for Excel) is obeyed and left out of the data. You can also pick one by hand.
- **Header toggle**: turn the first row into object keys, or get arrays of arrays. Blank and repeated column names are renamed so no column is lost.
- **Type inference (optional)**: `42` becomes a number, `true` / `FALSE` a boolean, `null` becomes `null`. Leading-zero values such as `03001234567` or `00501`, numbers with a `+` sign and IDs too long for a JavaScript number stay strings, so phone numbers, postcodes and account numbers are never mangled. Empty cells can become `null` too.
- **Nested JSON**: flatten objects and arrays to dot keys (`address.city`, `tags.0`) for CSV, and unflatten dot-key columns back into nested objects and arrays.
- **Flexible JSON input**: arrays of objects, a single object, arrays of arrays, arrays of plain values and newline-delimited JSON (NDJSON / JSON Lines).
- **Table preview** with a sticky header and row numbers (first 500 rows shown, every row converted).
- **Files**: open or drop `.csv`, `.tsv`, `.txt`, `.json` and `.ndjson` files. UTF-8, UTF-16 (Excel "Unicode Text") and Windows-1252 are decoded. Download the result with a matching file name, or copy it.
- **CSV output options**: delimiter, header row, CRLF or LF line endings, and a byte order mark so Excel opens UTF-8 correctly.
- **Protection against spreadsheet formulas (on by default)**: text cells, header names included, that start with `=`, `+`, `-`, `@`, a tab or a carriage return get a single quote (`'`) in front, so Excel, LibreOffice and Google Sheets read them as text instead of running them as formulas (CSV injection). Only text is guarded: a JSON number such as `-5` is written as `-5`, and so is a string that is just a plain number (`"-5"`, `"+923001234567"`), because a plain number cannot run anything. A string such as `"-5+5"` or `"=SUM(A1:A3)"` is guarded. The quote becomes part of the cell, so untick *Protect against spreadsheet formulas* when the CSV is for a program rather than a spreadsheet.
- **Private and offline**: plain HTML, CSS and JavaScript modules. No build step, no CDNs, no analytics, no cookies. Nothing leaves your browser.
- **Accessible**: keyboard friendly, screen reader announcements for results, visible focus, reduced-motion support, dark and light themes, works down to 360 px wide.

## FAQ

### Is this CSV to JSON converter free?

Yes. It is free and open source under the MIT License, with no sign-up and no ads.

### Is my file uploaded to a server?

No. The page is static files and the conversion runs in JavaScript in your browser tab. There is no server, no analytics and no cookies, and it keeps working offline once loaded.

### Does it handle commas and line breaks inside cells?

Yes. The parser follows RFC 4180, so quoted fields with commas, doubled quotes and line breaks are read correctly, and broken input such as an unclosed quote is reported with its line number.

### Will phone numbers with a leading zero be kept?

Yes. Values such as `03001234567`, `00501` or `+923001234567` and IDs too long for a JavaScript number stay strings even with type inference on, so they are never turned into numbers.

### Can it convert nested JSON to CSV?

Yes. Nested objects and arrays are flattened to dot keys such as `address.city` and `tags.0`, and *Nest dot-key columns* turns those columns back into nested JSON.

### Will Excel open the CSV correctly?

Tick *Add BOM for Excel* before downloading so Excel reads UTF-8 text (including Urdu and Arabic) correctly, and use the semicolon delimiter if your Excel uses a comma as the decimal separator.

## Run locally

The page uses JavaScript modules, which browsers do not load from `file://`, so serve the folder with any static server:

```bash
git clone https://github.com/asimcreative/csv-json-converter.git
cd csv-json-converter
npx serve .
```

Then open the address it prints. `python -m http.server` works just as well.

### Tests

The parsing and conversion logic lives in plain modules under `js/lib/` with no DOM access, and is covered by unit tests using Node's built-in test runner (Node 20 or newer, no packages to install):

```bash
npm test
```

## Project structure

```
csv-json-converter/
├── index.html            Page markup, SEO tags and how-to guide
├── css/style.css         All styles, dark and light themes
├── assets/               Favicon and social preview image
├── docs/screenshot.png   Screenshot used in this README
├── js/
│   ├── main.js           Wires the page together
│   ├── lib/              Pure logic, tested in Node
│   │   ├── csv-parse.js  RFC 4180 parser
│   │   ├── csv-write.js  CSV writer with minimal quoting
│   │   ├── delimiter.js  Delimiter auto-detection
│   │   ├── infer.js      Number, boolean and null inference
│   │   ├── flatten.js    Dot-key flatten and unflatten
│   │   ├── convert.js    CSV to JSON and JSON to CSV pipelines
│   │   └── files.js      Text decoding and file naming
│   └── ui/               Browser-only helpers (theme, table, files, DOM)
└── tests/                node:test unit tests
```

## Using the parser in your own code

The modules in `js/lib/` have no dependencies and work in browsers and Node:

```js
import { csvToJson, jsonToCsv } from './js/lib/convert.js';

const { data, delimiter, errors } = csvToJson('name;phone\nAyesha;03001234567', { inferTypes: true });
// data: [{ name: 'Ayesha', phone: '03001234567' }], delimiter: ';'

const { csv } = jsonToCsv('[{"user":{"name":"Ali"},"tags":["a","b"]}]');
// csv: 'user.name,tags.0,tags.1\r\nAli,a,b\r\n'

jsonToCsv('[{"f":"=1+1"}]').csv; // "f\r\n'=1+1\r\n"
jsonToCsv('[{"f":"=1+1"}]', { formulaGuard: false }).csv; // 'f\r\n=1+1\r\n'
```

## Known limits

- Very large files (tens of megabytes) work but the text boxes get slow, because the browser has to lay out all that text.
- A CSV cell cannot tell an empty string from a missing value. With type inference on, choose *Empty cells as null* if that matters.
- The formula guard is one-way: converting a guarded CSV back to JSON keeps the leading `'`.
- Column names that already contain a dot are split into nested objects when *Nest dot-key columns* is on.

## Contributing

Issues and pull requests are welcome. Please keep it dependency-free and build-free, put new logic in `js/lib/` with tests next to the existing ones in `tests/`, and run `npm test` before opening a pull request.

## License

[MIT](LICENSE) © 2026 [Muhammad Asim Saleem](https://www.asimsaleem.dev)
