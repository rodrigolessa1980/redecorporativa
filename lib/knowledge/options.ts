import "server-only";
import { requireMember } from "@/lib/auth/session";
import { read } from "@/lib/social/data";
import { audienceOptions } from "@/lib/social/labels";
import { getStructure } from "@/lib/structure";

/** Opções dos formulários de dúvida e de artigo. */
export async function formOptions() {
  const [me, s, tags] = await Promise.all([requireMember(), getStructure(), read<{ skills: string[] }>("tag_suggestions")]);
  const areas = s.companies.filter((c) => c.status === "active").flatMap((c) => [{ value: c.id, label: c.name },
    ...s.departments.filter((d) => d.company_id === c.id && d.status === "active").map((d) => ({ value: `${c.id}/${d.id}`, label: `${c.name} · ${d.name}` }))]);
  return { me, areas, audiences: audienceOptions(me).filter((a) => a.value !== "only_me"), suggestions: tags.skills };
}
