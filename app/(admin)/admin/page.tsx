import type { Metadata } from "next";
import Link from "next/link";
import { Badge, PageHeader } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Administração" };

type Metrics = {
  companies: number; roster_active: number; accounts_active: number; accounts_suspended: number; accounts_terminated: number;
  accounts_pending: number; by_company: { name: string; roster: number; active: number }[];
};

export default async function Page() {
  const me = await requireMember();
  if (!("metrics.read" in me.permissions)) redirect("/inicio");
  const db = await createClient();
  const { data, error } = await db.rpc("admin_metrics");
  if (error) throw new Error("Falha ao carregar os indicadores");
  const m = data as Metrics;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  return (
    <>
      <PageHeader title="Visão geral" description="Números agregados do acesso. Não há ranking nem acompanhamento individual." />
      {m.accounts_pending > 0 && "members.read" in me.permissions && (
        <Link href="/admin/usuarios?situacao=pending" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-card bg-amber-soft px-6 py-5 text-amber hover:brightness-97">
          <span className="font-semibold">{m.accounts_pending === 1 ? "1 pessoa aguarda" : `${m.accounts_pending} pessoas aguardam`} a confirmação do vínculo</span>
          <span className="underline underline-offset-4">Analisar</span>
        </Link>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <section className="card flex flex-col p-6 sm:p-8">
          <h2 className="text-lg font-bold">Ativação voluntária</h2>
          <p className="mt-4 font-display text-7xl font-bold tracking-tight text-accent">{pct(m.accounts_active, m.roster_active)}%</p>
          <p className="mt-2 text-soft">{m.accounts_active} de {m.roster_active} colaboradores já ativaram a conta.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {m.accounts_suspended > 0 && <Badge tone="amber">{m.accounts_suspended} com acesso suspenso</Badge>}
            {m.accounts_terminated > 0 && <Badge>{m.accounts_terminated} encerrados</Badge>}
          </div>
        </section>
        <section className="card p-6 sm:p-8">
          <h2 className="text-lg font-bold">Por empresa</h2>
          <ul className="mt-5 grid gap-5">
            {m.by_company.map((c) => (
              <li key={c.name}>
                <div className="flex justify-between gap-4"><span className="font-semibold">{c.name}</span><span className="text-sm text-soft">{c.active} de {c.roster}</span></div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
                  <div className="h-full rounded-full bg-[var(--c-blue)]" style={{ width: `${pct(c.active, c.roster)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
