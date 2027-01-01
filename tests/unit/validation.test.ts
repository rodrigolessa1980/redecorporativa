import { describe, expect, test } from "vitest";
import { decodeText, parseRoster } from "@/lib/validation/csv";
import { email, otp } from "@/lib/validation/schemas";

describe("planilha de colaboradores", () => {
  test("lê o formato do Excel em português", () => {
    const r = parseRoster('\uFEFFNome;E-mail;Matrícula;Admissão\r\n"Souza; Ana";ana@a.example;0012;3/2/2020\r\n\r\n');
    expect(r).toEqual({ rows: [{ name: "Souza; Ana", email: "ana@a.example", registration: "0012", branch: "", department: "", job_title: "", hired_on: "2020-02-03" }] });
  });
  test("aceita vírgula, aspas duplicadas e Windows-1252", () => {
    const bytes = Uint8Array.from([...'nome,email\n"Jo'].map((c) => c.charCodeAt(0)).concat(0xe3, ...[...'o ""Jo""",j@a.example'].map((c) => c.charCodeAt(0))));
    expect(parseRoster(decodeText(bytes.buffer))).toMatchObject({ rows: [{ name: 'João "Jo"' }] });
  });
  test("recusa arquivo sem as colunas mínimas, vazio ou grande demais", () => {
    expect(parseRoster("a;b\n1;2")).toHaveProperty("error");
    expect(parseRoster("nome;email\n")).toHaveProperty("error");
    expect(parseRoster("nome;email\n" + "a;b\n".repeat(501))).toHaveProperty("error");
  });
});

test("e-mail e código são normalizados", () => {
  expect(email.parse("  Ana@Empresa.COM.br ")).toBe("ana@empresa.com.br");
  expect(email.safeParse("ana@").success).toBe(false);
  expect(otp.parse("123 456")).toBe("123456");
  expect(otp.safeParse("12345a").success).toBe(false);
});
