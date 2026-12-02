// RFC 4180 fields, including escaped quotes, quoted commas/newlines, and CRLF.
export function csvRecords(source: string, maxRows: number, rowLabel: string): { values: string[]; line: number }[] {
  const text = source.replace(/^\uFEFF/, "");
  const records: { values: string[]; line: number }[] = [];
  let values: string[] = [];
  let value = "";
  let quoted = false;
  let closed = false;
  let line = 1;
  let startLine = 1;

  function field() {
    values.push(value);
    value = "";
    closed = false;
  }

  function record() {
    field();
    if (values.some((entry) => entry.trim())) records.push({ values, line: startLine });
    values = [];
    if (records.length > maxRows + 1) {
      throw new Error(`CSV may contain at most ${maxRows.toLocaleString("en-US")} ${rowLabel}.`);
    }
  }

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          value += '"';
          index++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        value += char;
        if (char === "\n") line++;
      }
    } else if (char === '"') {
      if (value || closed) throw new Error(`Invalid quote on CSV line ${line}.`);
      quoted = true;
    } else if (char === ",") {
      field();
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[index + 1] === "\n") index++;
      record();
      line++;
      startLine = line;
    } else if (closed) {
      if (char !== " " && char !== "\t") throw new Error(`Unexpected text after a quoted field on CSV line ${line}.`);
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error(`Unclosed quoted field starting near CSV line ${startLine}.`);
  if (value || values.length || closed) record();
  return records;
}
