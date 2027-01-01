/** Datas de eventos. O horário mostrado é sempre o do relógio do local do evento. */
export const TIMEZONES = [
  { value: "America/Sao_Paulo", label: "Brasília" }, { value: "America/Manaus", label: "Manaus" },
  { value: "America/Rio_Branco", label: "Rio Branco" }, { value: "America/Noronha", label: "Fernando de Noronha" },
];
type When = { starts_at: string; ends_at: string; timezone: string };
const format = (iso: string, timeZone: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone, ...options }).format(new Date(iso));
const clean = (s: string) => s.replace(".", "");

export const hour = (iso: string, zone: string) => format(iso, zone, { hour: "2-digit", minute: "2-digit" });
/** "2027-01-09", para comparar dias e preencher campos. */
export const isoDay = (iso: string, zone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(iso));
export const today = () => isoDay(new Date().toISOString(), TIMEZONES[0].value);

export const tile = (e: When) => ({
  day: format(e.starts_at, e.timezone, { day: "numeric" }), month: clean(format(e.starts_at, e.timezone, { month: "short" })), week: clean(format(e.starts_at, e.timezone, { weekday: "short" })),
});
export const longDay = (e: When) => {
  const year = isoDay(e.starts_at, e.timezone).slice(0, 4) !== today().slice(0, 4);
  const s = format(e.starts_at, e.timezone, { weekday: "long", day: "numeric", month: "long", ...(year && { year: "numeric" }) });
  return s[0].toUpperCase() + s.slice(1);
};
const zoneNote = (zone: string) => (zone === TIMEZONES[0].value ? "" : `, horário de ${TIMEZONES.find((z) => z.value === zone)?.label ?? zone}`);
export const hours = (e: When) => `${hour(e.starts_at, e.timezone)} às ${hour(e.ends_at, e.timezone)}${zoneNote(e.timezone)}`;
export const shortWhen = (e: When) => { const t = tile(e); return `${t.week}, ${t.day} de ${t.month}, ${hour(e.starts_at, e.timezone)}`; };

// Meses no formato "2027-01".
export const monthName = (month: string) => {
  const s = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T00:00:00Z`));
  return s[0].toUpperCase() + s.slice(1);
};
export const addMonths = (month: string, n: number) => {
  const d = new Date(`${month}-15T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};
/** Semanas completas, de domingo a sábado, que cobrem o mês. */
export function monthGrid(month: string): string[][] {
  const first = new Date(`${month}-01T00:00:00Z`);
  first.setUTCDate(1 - first.getUTCDay());
  const weeks: string[][] = [];
  do {
    weeks.push(Array.from({ length: 7 }, (_, i) => { const d = new Date(first); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10); }));
    first.setUTCDate(first.getUTCDate() + 7);
  } while (first.toISOString().slice(0, 7) === month);
  return weeks;
}
export const dayName = (day: string) => new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** Arquivo que leva o evento para a agenda do celular, com lembretes de um dia e de uma hora antes. */
export function calendarFile(e: When & { id: string; title: string; description: string; location: string; status: string }, now = new Date()): string {
  const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d+/g, "");
  const safe = (s: string) => s.replace(/\\/g, "\\\\").replace(/[;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  const alarm = (before: string) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${safe(e.title)}`, `TRIGGER:-${before}`, "END:VALARM"];
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FLOW Connect//Eventos//PT", "BEGIN:VEVENT", `UID:${e.id}@flow-connect`, `DTSTAMP:${utc(now.toISOString())}`,
    `DTSTART:${utc(e.starts_at)}`, `DTEND:${utc(e.ends_at)}`, `SUMMARY:${safe(e.title)}`, `LOCATION:${safe(e.location)}`, `DESCRIPTION:${safe(e.description)}`,
    `STATUS:${e.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`, ...(e.status === "cancelled" ? [] : [...alarm("P1D"), ...alarm("PT1H")]), "END:VEVENT", "END:VCALENDAR",
  ].map(fold).join("\r\n") + "\r\n";
}
/** O padrão limita cada linha a 75 bytes; a continuação começa com um espaço. */
function fold(line: string): string {
  const out: string[] = [];
  let current = "", size = 0;
  for (const c of line) {
    const n = new TextEncoder().encode(c).length;
    if (size + n > 74) { out.push(current); current = ""; size = 0; }
    current += c; size += n;
  }
  return [...out, current].join("\r\n ");
}
