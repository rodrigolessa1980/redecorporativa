export const DOCUMENTS: Record<string, string> = {
  pdf: "application/pdf", txt: "text/plain", csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
const OFFICE = { xlsx: "xl/workbook.xml", docx: "word/document.xml", pptx: "ppt/presentation.xml" } as const;

/** Reconhece o arquivo pelo conteúdo, e não só pelo nome. Nulo quando não é um tipo aceito ou quando traz macros. */
export function detect(name: string, bytes: Buffer): string | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (bytes.length < 5) return null;
  if (ext === "pdf") return bytes.subarray(0, 5).toString("latin1") === "%PDF-" ? ext : null;
  if (ext in OFFICE) {
    const zip = bytes.readUInt32BE(0) === 0x504b0304 && bytes.includes("[Content_Types].xml") && bytes.includes(OFFICE[ext as keyof typeof OFFICE]);
    return zip && !/vbaProject/i.test(bytes.toString("latin1")) ? ext : null;
  }
  if (ext === "txt" || ext === "csv") return bytes.includes(0) ? null : ext;
  return null;
}
