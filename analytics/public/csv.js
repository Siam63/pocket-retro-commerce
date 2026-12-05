export const layouts = {
  sale: ["day","channel","reference","sku","quantity","amount","tax","directCosts"],
  expense: ["day","reference","category","amount"],
  cost: ["day","sku","amount"]
};

export function readCsv(source) {
  const text = source.replace(/^\uFEFF/, "");
  const records = [];
  let row = [], value = "", state = "start";
  function cell() { row.push(value); value = ""; state = "start"; }
  function record() {
    cell();
    if (row.some(value => value.trim())) records.push(row);
    row = [];
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (state === "quoted") {
      if (ch !== '"') value += ch;
      else if (text[i+1] === '"') { value += ch; i++; }
      else state = "closed";
      continue;
    }
    if (ch === ",") cell();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i+1] === "\n") i++;
      record();
    } else if (state === "closed" || (ch === '"' && state !== "start")) throw Error("Malformed CSV quoting.");
    else if (ch === '"') state = "quoted";
    else { value += ch; state = "plain"; }
  }
  if (state === "quoted") throw Error("Unclosed quoted field.");
  if (row.length || state !== "start") record();
  const headers = records.shift()?.map(value => value.trim());
  if (!headers?.length || headers.some(value => !value) || new Set(headers).size !== headers.length) {
    throw Error("Use a header row with unique, nonempty column names.");
  }
  if (records.some(values => values.length !== headers.length)) throw Error("Every CSV row must match the header width.");
  if (records.length < 1 || records.length > 250) throw Error("Use 1–250 rows per file.");
  return { headers, records };
}

export function writeCsv(rows) {
  return rows.map(row => row.map(value => {
    let text = String(value ?? "");
    if (typeof value === "string" && /^[\s\uFEFF]*[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"','""') + '"';
  }).join(",")).join("\r\n") + "\r\n";
}
