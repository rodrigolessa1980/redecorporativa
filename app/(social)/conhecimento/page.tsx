import { ClipboardCheck, Plus, SlidersHorizontal } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FlowArt } from "@/components/brand/flow-art";
import { ArticleCard, Pager, SearchBox, TopicIcon } from "@/components/knowledge/parts";
import { buttonClass } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Empty } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { TOPICS } from "@/lib/knowledge/labels";
import type { ArticleItem, Results } from "@/lib/knowledge/types";
import { read } from "@/lib/social/data";
import { getStructure } from "@/lib/structure";

export const metadata: Metadata = { title: "Base de conhecimento" };
const PER_PAGE = 18, UUID = /^[0-9a-f-]{36}$/, DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const validDay = (d: string) => DAY.test(d) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMember();
  const s = await searchParams;
  const word = (k: string, max = 60) => String(s[k] ?? "").slice(0, max);
  const q = word("q", 160), author = word("autor"), skill = word("habilidade"), review = s.revisar === "1";
  const category = TOPICS.some((c) => c.value === s.categoria) ? s.categoria! : "";
  const [company = "", department = ""] = word("area", 80).split("/").map((x) => (UUID.test(x) ? x : ""));
  const from = validDay(word("de")) ? s.de! : "", to = validDay(word("ate")) ? s.ate! : "";
  const page = Math.min(Math.max(Number.parseInt(s.pagina ?? "1", 10) || 1, 1), 500);
  const [structure, list] = await Promise.all([getStructure(), read<Results<ArticleItem>>("search_articles", {
    p_query: q, p_category: category || null, p_company: company || null, p_department: department || null, p_author: author, p_skill: skill, p_from: from || null, p_to: to || null,
    p_review: review, p_offset: (page - 1) * PER_PAGE, p_limit: PER_PAGE,
  })]);
  const area = [company, department].filter(Boolean).join("/");
  const extra = [area, author, skill, from, to].filter(Boolean).length;
  const now = { ...(q && { q }), ...(category && { categoria: category }), ...(area && { area }), ...(author && { autor: author }), ...(skill && { habilidade: skill }), ...(from && { de: from }), ...(to && { ate: to }), ...(review && { revisar: "1" }) };
  const href = (over: Record<string, string>) => `/conhecimento?${new URLSearchParams(Object.entries({ ...now, ...over }).filter(([, v]) => v))}`;
  const curates = "knowledge.curate" in me.permissions, filtered = Object.keys(now).length > 0;
  const areas = structure.companies.filter((c) => c.status === "active").flatMap((c) => [{ value: c.id, label: c.name },
    ...structure.departments.filter((d) => d.company_id === c.id && d.status === "active").map((d) => ({ value: `${c.id}/${d.id}`, label: `${c.name} · ${d.name}` }))]);
  return (
    <>
      <section className="relative mb-6 overflow-hidden rounded-card bg-deep px-5 py-8 text-white sm:px-10 sm:py-12">
        <FlowArt className="absolute inset-y-0 right-0 h-full w-3/5 opacity-35 max-sm:hidden" />
        <div className="relative max-w-2xl">
          <h1 className="text-3xl font-bold sm:text-4xl">Base de conhecimento</h1>
          <p className="mt-2 text-on-deep">O que o grupo já resolveu, pronto para você usar.</p>
          <form role="search" className="mt-6 text-ink">
            {category && <input type="hidden" name="categoria" value={category} />}
            <SearchBox q={q} label="Buscar na base" placeholder="O que você precisa resolver?" />
          </form>
        </div>
      </section>

      <nav aria-label="Categorias" className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {[{ value: "" as const, label: "Tudo" }, ...TOPICS].map((c) => (
          <Link key={c.value} href={href({ categoria: c.value })} aria-current={c.value === category ? "page" : undefined}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold hover:bg-sunken aria-[current=page]:border-action aria-[current=page]:bg-action aria-[current=page]:text-on-action">
            {c.value && <TopicIcon topic={c.value} className="size-4.5" />}{c.label}
          </Link>
        ))}
      </nav>

      <div className="mb-6 flex flex-wrap items-start gap-2">
        <details className="group min-w-0 open:basis-full" open={extra > 0}>
          <summary className={`${buttonClass("quiet", "sm")} list-none [&::-webkit-details-marker]:hidden`}><SlidersHorizontal className="size-4" aria-hidden="true" />Mais filtros{extra > 0 && ` (${extra})`}</summary>
          <form className="card mt-3 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {q && <input type="hidden" name="q" value={q} />}{category && <input type="hidden" name="categoria" value={category} />}
            <Select label="Empresa ou departamento" name="area" optional empty="Todos" defaultValue={area} options={areas} />
            <Field label="Autor da solução" name="autor" optional defaultValue={author} maxLength={60} />
            <Field label="Habilidade" name="habilidade" optional defaultValue={skill} maxLength={60} placeholder="Excel" />
            <Field label="Atualizado de" name="de" type="date" optional defaultValue={from} />
            <Field label="Até" name="ate" type="date" optional defaultValue={to} />
            <div className="flex items-end gap-2"><button className={buttonClass()}>Filtrar</button><Link href="/conhecimento" className={buttonClass("quiet")}>Limpar</Link></div>
          </form>
        </details>
        {curates && <Link href={href({ revisar: review ? "" : "1" })} aria-current={review ? "page" : undefined} className={`${buttonClass(review ? "primary" : "quiet", "sm")}`}><ClipboardCheck className="size-4" aria-hidden="true" />Precisam de revisão</Link>}
        {curates && <Link href="/conhecimento/novo" className={buttonClass("quiet", "sm")}><Plus className="size-4" aria-hidden="true" />Novo artigo</Link>}
      </div>

      {list.items.length === 0
        ? (review ? <Empty title="Tudo em dia">Nenhum artigo precisa de revisão agora.</Empty>
          : filtered ? <><Empty title="Ainda não temos essa resposta">Tente outras palavras ou pergunte aos colegas: a solução pode virar o próximo artigo.</Empty><p className="mt-5 text-center"><Link href="/duvidas/nova" className={buttonClass()}>Fazer uma pergunta</Link></p></>
            : <Empty title="A base começa com a primeira solução">Quando uma dúvida for resolvida, a resposta aceita pode ser publicada aqui.</Empty>)
        : <ul aria-label="Artigos" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.items.map((a) => <ArticleCard key={a.id} a={a} />)}</ul>}
      <Pager page={page} more={list.more} href={(n) => href({ pagina: String(n) })} />
    </>
  );
}
