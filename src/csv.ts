// Minimal RFC 4180 CSV reader/writer. Behaviour follows the Rust `csv` crate used by the desktop and
// Android builds so a file written by one platform imports on another:
//   - fields are separated by commas; a quote only opens a quoted field at the start of a field
//   - records end at \n, \r\n or a lone \r; completely blank lines are skipped
//   - records may have differing numbers of fields

/** Parses CSV text (without BOM handling) into records. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false; // the current field was opened with a quote
  let inQuotes = false;
  let started = false; // anything seen for the current record

  const endField = () => {
    row.push(field);
    field = "";
    quoted = false;
  };
  const endRecord = () => {
    const blank = row.length === 0 && field === "" && !quoted;
    if (!blank) {
      endField();
      rows.push(row);
    }
    row = [];
    field = "";
    quoted = false;
    started = false;
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"' && field === "" && !quoted) {
      inQuotes = true;
      quoted = true;
      started = true;
    } else if (c === ",") {
      endField();
      started = true;
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      endRecord();
    } else {
      field += c;
      started = true;
    }
  }
  if (started || field !== "" || quoted || row.length > 0) endRecord();
  return rows;
}

/** Serialises records; fields are quoted only when they need to be. Records end with \n. */
export function toCsv(rows: string[][]): string {
  return rows
    .map((r) =>
      r
        .map((f) => (/[",\r\n]/.test(f) || (r.length === 1 && f === "") ? `"${f.replace(/"/g, '""')}"` : f))
        .join(","),
    )
    .join("\n")
    .concat(rows.length ? "\n" : "");
}
