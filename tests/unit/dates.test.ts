import { expect, test } from "vitest";
import { addMonths, calendarFile, hours, isoDay, monthGrid } from "@/lib/social/dates";

const e = { id: "1", title: "Café; com, todos", description: "Linha 1\nLinha 2 " + "ção ".repeat(40), location: "Sala \\ Ipê", status: "scheduled",
  starts_at: "2027-01-10T01:30:00+00:00", ends_at: "2027-01-10T03:00:00+00:00", timezone: "America/Manaus" };

test("horário e dia são os do local do evento", () => {
  expect(hours(e)).toBe("21:30 às 23:00, horário de Manaus");
  expect(hours({ ...e, timezone: "America/Sao_Paulo" })).toBe("22:30 às 00:00");
  expect(isoDay(e.starts_at, "America/Manaus")).toBe("2027-01-09");
});

test("meses: semanas completas, virada de ano e mês que começa no domingo", () => {
  const jan = monthGrid("2027-01");
  expect([jan[0][0], jan.at(-1)![6], jan.length]).toEqual(["2026-12-27", "2027-02-06", 6]);
  expect([monthGrid("2026-02").length, monthGrid("2026-02")[0][0]]).toEqual([4, "2026-02-01"]);
  expect([addMonths("2027-01", -1), addMonths("2027-12", 1)]).toEqual(["2026-12", "2028-01"]);
});

test("arquivo de agenda: texto escapado, linhas de até 75 bytes e lembretes", () => {
  const file = calendarFile(e, new Date("2027-01-01T12:00:00Z"));
  expect(file).toContain("DTSTART:20270110T013000Z\r\n");
  expect(file).toContain("SUMMARY:Café\\; com\\, todos\r\n");
  expect(file).toContain("LOCATION:Sala \\\\ Ipê\r\n");
  expect(file.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  expect(file.replace(/\r\n /g, "")).toContain("Linha 1\\nLinha 2 ção");
  expect(file.match(/BEGIN:VALARM/g)).toHaveLength(2);
  expect(calendarFile({ ...e, status: "cancelled" })).not.toContain("VALARM");
});
