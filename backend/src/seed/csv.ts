import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import { parse } from 'csv-parse';
import { assertColumns, type CsvRow } from './parse.js';

/** Streams the rows of a CSV file, after checking that its header has the required columns. */
export async function* readCsv(path: string, required: readonly string[]): AsyncGenerator<CsvRow> {
  try {
    await access(path);
  } catch {
    throw new Error(
      `CSV file not found: ${path}. Put the provided files in the folder set by SEED_DATA_DIR ` +
        '(see README.md § Installation).',
    );
  }
  const parser = createReadStream(path).pipe(
    parse({
      bom: true,
      skip_empty_lines: true,
      columns: (header: string[]) => {
        const columns = header.map((column) => column.trim());
        assertColumns(path, columns, required);
        return columns;
      },
    }),
  );
  for await (const row of parser) {
    yield row as CsvRow;
  }
}
