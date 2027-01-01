import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Pager, QuestionCard, SearchBox, tabClass } from "@/components/knowledge/parts";
import { buttonClass } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { TOPICS } from "@/lib/knowledge/labels";
import type { QuestionItem, Results } from "@/lib/knowledge/types";
import { read } from "@/lib/social/data";

export const metadata: Metadata = { title: "Dúvidas" };
const VIEWS = [["", "Em aberto", "open"], ["resolvidas", "Resolvidas", "solved"], ["minhas", "Minhas", "mine"], ["comigo", "Comigo", "assigned"], ["todas", "Todas", "all"]] as const;
const EMPTY = {
  open: ["Nenhuma dúvida esperando resposta", "Travou em alguma coisa? Pergunte. Alguém do grupo pode já ter resolvido."],
  solved: ["Ainda não há dúvidas resolvidas", "Quando uma resposta for aceita como solução, ela aparece aqui."],
  mine: ["Você ainda não perguntou nada", "Uma boa pergunta ajuda também quem vier depois."],
  assigned: ["Nada com você agora", "Aqui ficam as dúvidas em aberto em que indicaram você como responsável."],
  all: ["Nenhuma dúvida por aqui", "Que tal fazer a primeira pergunta?"],
} as const;
const PER_PAGE = 20;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireMember();
  const s = await searchParams;
  const q = String(s.q ?? "").slice(0, 160), tag = String(s.assunto ?? "").slice(0, 40), category = TOPICS.some((c) => c.value === s.categoria) ? s.categoria! : "";
  // Quem busca quer o assunto todo, não só o que está em aberto.
  const [view, , scope] = VIEWS.find(([v]) => v === (s.ver ?? (q || tag ? "todas" : ""))) ?? VIEWS[0];
  const page = Math.min(Math.max(Number.parseInt(s.pagina ?? "1", 10) || 1, 1), 500);
  const list = await read<Results<QuestionItem>>("list_questions", { p_query: q, p_view: scope, p_category: category || null, p_tag: tag, p_offset: (page - 1) * PER_PAGE, p_limit: PER_PAGE });
  const href = (v: string, n = 1) => `/duvidas?${new URLSearchParams({ ver: v, ...(q && { q }), ...(tag && { assunto: tag }), ...(category && { categoria: category }), ...(n > 1 && { pagina: String(n) }) })}`;
  return (
    <>
      <PageHeader title="Dúvidas" description="Pergunte sobre o trabalho e ajude com o que você já aprendeu.">
        <Link href="/duvidas/nova" className={buttonClass()}><Plus className="size-5" aria-hidden="true" />Fazer uma pergunta</Link>
      </PageHeader>
      <form role="search" className="card mb-5 grid gap-3 p-4 sm:p-5">
        <SearchBox q={q} label="Buscar dúvidas" placeholder="Planilha, estoque, esteira…" />
        <div className="flex flex-wrap items-center gap-2">
          <select name="categoria" aria-label="Categoria" defaultValue={category} className="min-h-11 max-w-full rounded-full border border-line bg-surface px-4 text-sm font-semibold">
            <option value="">Todas as categorias</option>{TOPICS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          {tag && <><input type="hidden" name="assunto" value={tag} /><Link href={`/duvidas${q ? `?q=${encodeURIComponent(q)}` : ""}`} className={buttonClass("quiet", "sm")}>Assunto: {tag} <span aria-hidden="true">×</span><span className="sr-only">, retirar filtro</span></Link></>}
        </div>
      </form>
      <nav aria-label="Mostrar" className="-mx-4 mb-5 flex gap-1 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
        {VIEWS.map(([v, label]) => <Link key={v} href={href(v)} aria-current={v === view ? "page" : undefined} className={tabClass}>{label}</Link>)}
      </nav>
      {list.items.length === 0
        ? (q || tag || category ? <Empty title="Nada encontrado com esse filtro">Tente outras palavras, ou faça a pergunta: ela pode ser a dúvida de mais gente.</Empty> : <Empty title={EMPTY[scope][0]}>{EMPTY[scope][1]}</Empty>)
        : <ul aria-label="Dúvidas" className="grid gap-4">{list.items.map((x) => <QuestionCard key={x.id} q={x} />)}</ul>}
      <Pager page={page} more={list.more} href={(n) => href(view, n)} />
    </>
  );
}
