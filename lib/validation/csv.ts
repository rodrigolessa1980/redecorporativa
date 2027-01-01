export type RosterRow = {
  name: string; email: string; registration: string; branch: string; department: string; job_title: string; hired_on: string;
};

const COLUMNS: Record<string, keyof RosterRow> = {
  nome: "name", email: "email", "e-mail": "email", matricula: "registration", filial: "branch",
  departamento: "department", setor: "department", cargo: "job_title", admissao: "hired_on",
};

/** Excel em português costuma salvar CSV em Windows-1252. */
export function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function split(text: string, delimiter: string): string[][] {
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const row = rows[rows.length - 1];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { row[row.length - 1] += '"'; i++; }
      else if (c === '"') quoted = false;
      else row[row.length - 1] += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows.filter((r) => r.some((cell) => cell.trim()));
}

const plain = (s: string) => s.replace(/^\uFEFF/, "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function parseRoster(text: string): { rows: RosterRow[] } | { error: string } {
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const table = split(text, firstLine.includes(";") ? ";" : ",");
  const header = (table.shift() ?? []).map((h) => COLUMNS[plain(h)]);
  if (!header.includes("name") || !header.includes("email")) {
    return { error: "A primeira linha precisa ter pelo menos as colunas nome e email." };
  }
  if (table.length === 0) return { error: "O arquivo não tem nenhum colaborador." };
  if (table.length > 500) return { error: "Importe até 500 colaboradores por vez." };

  const rows = table.map((cells) => {
    const row: RosterRow = { name: "", email: "", registration: "", branch: "", department: "", job_title: "", hired_on: "" };
    header.forEach((key, i) => { if (key) row[key] = (cells[i] ?? "").trim(); });
    const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(row.hired_on);
    if (br) row.hired_on = `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
    return row;
  });
  return { rows };
}
