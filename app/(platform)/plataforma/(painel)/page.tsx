import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Badge, Empty, initials, PageHeader } from "@/components/ui/page";
import { requirePlatform } from "@/lib/auth/session";
import { type Client, type Clients, platform } from "@/lib/platform";

export const metadata: Metadata = { title: "Clientes" };

const people = (c: Client) => `${c.accounts} de ${c.roster} ${c.roster === 1 ? "pessoa ativou" : "pessoas ativaram"} a conta`;

export default async function Page({ searchParams }: { searchParams: Promise<{ busca?: string | string[] }> }) {
  await requirePlatform();
  const { busca } = await searchParams;
  const query = typeof busca === "string" ? busca.slice(0, 120) : "";
  const { active, suspended, waiting, clients } = await platform<Clients>("platform_clients", { p_query: query });
  const summary = [
    `${active} ${active === 1 ? "cliente ativo" : "clientes ativos"}`,
    waiting > 0 && `${waiting} aguardando o primeiro acesso`, suspended > 0 && `${suspended} ${suspended === 1 ? "suspenso" : "suspensos"}`,
  ].filter(Boolean).join(", ");
  const create = <Link href="/plataforma/clientes/novo" className={buttonClass()}>Cadastrar cliente</Link>;
  if (active + suspended === 0) {
    return (
      <>
        <PageHeader title="Clientes" />
        <div className="card grid justify-items-center px-6 py-16 text-center sm:py-24">
          <h2 className="text-2xl font-bold">Cadastre seu primeiro cliente</h2>
          <p className="mt-3 mb-7 max-w-md text-soft">Com o nome da empresa, o domínio de e-mail e uma pessoa para administrar, a rede dela já fica pronta para usar.</p>
          {create}
        </div>
      </>
    );
  }
  return (
    <>
      <PageHeader title="Clientes" description={`${summary}.`}>{create}</PageHeader>
      <form role="search" className="relative mb-6 max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-soft" aria-hidden="true" />
        <input type="search" name="busca" defaultValue={query} aria-label="Buscar cliente" placeholder="Nome ou domínio" className="field !pl-12" />
      </form>
      {clients.length === 0 ? <Empty title="Nenhum cliente encontrado">Confira o nome ou o domínio. <Link href="/plataforma" className="font-semibold underline underline-offset-4">Ver todos</Link></Empty> : (
        <ul aria-label="Clientes" className="grid gap-4 md:grid-cols-2">
          {clients.map((c) => (
            <li key={c.id} className="card relative flex gap-4 p-5 transition-colors hover:border-accent sm:p-6">
              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-tint font-display text-lg font-bold text-accent">{initials(c.name.replace(/^grupo\s+/i, ""))}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-lg font-bold break-words"><Link href={`/plataforma/clientes/${c.id}`} className="after:absolute after:inset-0 after:rounded-card">{c.name}</Link></h2>
                  {c.status === "inactive" ? <Badge tone="red">Suspenso</Badge> : c.admin?.pending && <Badge tone="amber">Aguarda primeiro acesso</Badge>}
                </div>
                <p className="mt-1 text-sm break-words text-soft">{c.domains.map((d) => `@${d}`).join(", ") || "Sem domínio ativo"}</p>
                <p className="mt-3 text-sm">{people(c)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {clients.length === 100 && <p className="mt-5 text-soft">Mostrando 100 clientes. Use a busca para encontrar os demais.</p>}
    </>
  );
}
