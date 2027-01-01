import { Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CommunityCard } from "@/components/communities/card";
import { CommunityForm } from "@/components/communities/forms";
import { buttonClass } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { read } from "@/lib/social/data";
import { CATEGORIES } from "@/lib/social/labels";
import type { Community } from "@/lib/social/types";

export const metadata: Metadata = { title: "Comunidades" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; categoria?: string; minhas?: string }> }) {
  await requireMember();
  const s = await searchParams;
  const q = String(s.q ?? "").slice(0, 80), mine = s.minhas === "1";
  const category = CATEGORIES.some((c) => c.value === s.categoria) ? s.categoria! : "";
  const list = await read<Community[]>("list_communities", { p_query: q, p_category: category || null, p_mine: mine });
  const tab = "inline-flex min-h-11 items-center rounded-full px-4 font-semibold text-soft hover:bg-sunken aria-[current=page]:bg-action aria-[current=page]:text-on-action";
  return (
    <>
      <PageHeader title="Comunidades" description="Gente de empresas diferentes com algo em comum. Entre e saia quando quiser.">
        <CommunityForm tone="primary" trigger={<><Plus className="size-5" aria-hidden="true" />Criar comunidade</>} />
      </PageHeader>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Mostrar" className="flex gap-1">
          <Link href="/comunidades" aria-current={mine ? undefined : "page"} className={tab}>Todas</Link>
          <Link href="?minhas=1" aria-current={mine ? "page" : undefined} className={tab}>Minhas</Link>
        </nav>
        <form role="search" className="flex w-full flex-wrap gap-2 sm:w-auto">
          {mine && <input type="hidden" name="minhas" value="1" />}
          <label htmlFor="q" className="sr-only">Nome ou assunto</label>
          <input id="q" name="q" type="search" defaultValue={q} placeholder="Nome ou assunto" className="field !min-h-11 !w-auto min-w-0 flex-1 !rounded-full !py-1.5" />
          <select name="categoria" aria-label="Categoria" defaultValue={category} className="min-h-11 max-w-full rounded-full border border-line bg-surface px-4 text-sm font-semibold">
            <option value="">Todas as categorias</option>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <button aria-label="Buscar" className={`${buttonClass("quiet", "sm")} !min-h-11`}><Search className="size-5" aria-hidden="true" /></button>
        </form>
      </div>
      {list.length === 0
        ? <Empty title={q || category ? "Nenhuma comunidade com esse filtro" : mine ? "Você ainda não participa de nenhuma" : "Nenhuma comunidade ainda"}>{mine ? "Veja todas e entre nas que combinam com você." : "Que tal criar a primeira? Corrida, churrasco, planilhas: vale qualquer assunto em comum."}</Empty>
        : <ul aria-label="Comunidades" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.map((c) => <CommunityCard key={c.id} c={c} />)}</ul>}
    </>
  );
}
