import { expect, test } from "vitest";
import { detect } from "@/lib/knowledge/detect";
import { looksSensitive } from "@/lib/knowledge/sensitive";

test("reconhece anexos pelo conteúdo e recusa disfarce, macro e executável", () => {
  const zip = (...names: string[]) => Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.from(names.join("\0"))]);
  expect(detect("a.PDF", Buffer.from("%PDF-1.7"))).toBe("pdf");
  expect(detect("a.xlsx", zip("[Content_Types].xml", "xl/workbook.xml"))).toBe("xlsx");
  expect(detect("a.csv", Buffer.from("código;qtd\n1;2"))).toBe("csv");
  for (const [name, bytes] of [["a.pdf", Buffer.from("<html>")], ["a.xlsx", zip("[Content_Types].xml", "word/document.xml")], ["a.xlsx", zip("[Content_Types].xml", "xl/workbook.xml", "xl/vbaProject.bin")],
    ["a.xlsm", zip("[Content_Types].xml", "xl/workbook.xml")], ["a.txt", Buffer.from([77, 90, 0, 1, 2, 3])], ["a.exe", Buffer.from("MZ123456")], ["a.html", Buffer.from("<html>")], ["a.pdf", Buffer.alloc(0)]] as const) {
    expect(detect(name, bytes), name).toBeNull();
  }
});

test("avisa sobre assuntos de canal reservado sem incomodar dúvidas de processo", () => {
  for (const s of ["Sofri assédio do meu chefe", "Quanto é o SALÁRIO do fulano?", "Recebi uma advertência", "Como denunciar um colega"]) expect(looksSensitive(s), s).toBe(true);
  for (const s of ["Como conferir duas planilhas?", "A esteira 3 para sozinha", "Onde anexo a nota fiscal?"]) expect(looksSensitive(s), s).toBe(false);
});
