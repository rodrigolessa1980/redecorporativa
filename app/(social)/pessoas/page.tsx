import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PersonCard } from "@/components/profile/people";
import { buttonClass } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { read } from "@/lib/social/data";
import type { DirectoryPerson } from "@/lib/social/types";
import { getStructure } from "@/lib/structure";

export const metadata: Metadata = { title: "Encontrar pessoas" };
type Search = { q?: string; empresa?: string; ajuda?: string; depois?: string; id?: string };
const UUID = /^[0-9a-f-]{36}$/;

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  await requireMember();
  const s = await searchParams;
  const q = String(s.q ?? "").slice(0, 120), company = UUID.test(s.empresa ?? "") ? s.empresa! : "", help = s.ajuda === "1";
  const [structure, page] = await Promise.all([getStructure(), read<{ people: DirectoryPerson[]; next: { name: string; id: string } | null }>("search_people", {
    p_query: q, p_company: company || null, p_can_help: help, p_after: UUID.test(s.id ?? "") ? s.depois ?? null : null, p_after_id: UUID.test(s.id ?? "") ? s.id : null,
  })]);
  const params = new URLSearchParams({ ...(q && { q }), ...(company && { empresa: company }), ...(help && { ajuda: "1" }) });
  return (
    <>
      <PageHeader title="Encontrar pessoas" description="Pergunte do seu jeito: quem pratica corrida, quem entende de logística, quem pode ajudar com planilhas." />
      <form role="search" className="card mb-6 grid gap-3 p-4 sm:p-5">
        <div className="flex gap-2">
          <label htmlFor="q" className="sr-only">Nome, habilidade, interesse, cargo ou cidade</label>
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-soft" aria-hidden="true" />
            <input id="q" name="q" type="search" defaultValue={q} placeholder="Nome, habilidade, interesse ou cargo" className="field !rounded-full !pl-12" />
          </div>
          <button className={`${buttonClass()} max-sm:!px-4`}>Buscar</button>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <select name="empresa" aria-label="Empresa" defaultValue={company} className="min-h-11 max-w-full rounded-full border border-line bg-surface px-4 text-sm font-semibold">
            <option value="">Todas as empresas</option>
            {structure.companies.filter((c) => c.status === "active").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-medium"><input type="checkbox" name="ajuda" value="1" defaultChecked={help} className="size-5" />Só quem se dispõe a ajudar</label>
        </div>
      </form>
      {page.people.length === 0
        ? <Empty title="Ninguém por aqui com esses termos">Tente uma palavra só, como “Excel” ou “corrida”. Informações que a pessoa reservou não entram na busca.</Empty>
        : <ul aria-label="Pessoas" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{page.people.map((p) => <PersonCard key={p.id} person={p} query={q} />)}</ul>}
      {page.next && <p className="mt-6 text-center"><Link className={buttonClass("quiet")} href={`?${params}&${new URLSearchParams({ depois: page.next.name, id: page.next.id })}`}>Ver mais pessoas</Link></p>}
    </>
  );
}
