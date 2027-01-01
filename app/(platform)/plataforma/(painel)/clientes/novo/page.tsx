import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, Submit } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { requirePlatform } from "@/lib/auth/session";
import { platform, type StandardTerms } from "@/lib/platform";
import { createClientOrg } from "../../../actions";

export const metadata: Metadata = { title: "Cadastrar cliente" };

const AFTER = [
  ["A rede nasce isolada", "Ninguém de outro cliente vê o que acontece nela, e ela não vê os outros."],
  ["O administrador entra", "Com o próprio e-mail, sem senha. Você copia o convite pronto na próxima tela."],
  ["O cliente assume", "Ele cadastra filiais, setores e colaboradores, e decide quem administra."],
];

export default async function Page() {
  await requirePlatform();
  const draft = (await platform<StandardTerms[]>("platform_terms")).some((t) => !t.reviewed_at);
  return (
    <>
      <PageHeader title="Cadastrar cliente" description="Você pode corrigir estes dados até o administrador entrar pela primeira vez." />
      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section className="card p-6 sm:p-8">
          <ActionForm action={createClientOrg} className="grid gap-8">
            <fieldset className="grid gap-5">
              <legend className="mb-5 font-display text-xl font-bold">Empresa</legend>
              <Field label="Nome do cliente" name="name" maxLength={120} autoComplete="off" hint="Como o grupo ou a empresa aparece na rede." />
              <Field label="Primeira empresa" name="company" optional maxLength={120} autoComplete="off" hint="Preencha se for um grupo com várias empresas. As demais entram depois." />
              <Field label="Domínio de e-mail" name="domain" maxLength={254} placeholder="empresa.com.br" autoCapitalize="none" autoComplete="off" spellCheck={false} hint="A parte depois do @. Só quem tem e-mail nele consegue se cadastrar." />
            </fieldset>
            <fieldset className="grid gap-5">
              <legend className="mb-5 font-display text-xl font-bold">Primeiro administrador</legend>
              <Field label="Nome completo" name="admin_name" maxLength={160} autoComplete="off" />
              <Field label="E-mail corporativo" name="admin_email" type="email" placeholder="nome@empresa.com.br" autoCapitalize="none" autoComplete="off" spellCheck={false} />
            </fieldset>
            {draft && <p className="rounded-2xl bg-amber-soft px-5 py-4 text-sm text-amber">Os termos padrão ainda são uma minuta. <Link href="/plataforma/termos" className="font-semibold underline underline-offset-4">Revise os textos</Link> antes de atender um cliente real.</p>}
            <div className="flex flex-wrap items-center gap-4"><Submit>Cadastrar cliente</Submit><Link href="/plataforma" className="py-2 text-sm font-semibold underline underline-offset-4">Cancelar</Link></div>
          </ActionForm>
        </section>
        <aside className="rounded-card bg-deep p-6 text-white sm:p-8">
          <h2 className="text-xl font-bold">O que acontece depois</h2>
          <ol className="mt-6 grid gap-6">
            {AFTER.map(([title, text], i) => (
              <li key={title} className="flex gap-4">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-white/12 font-display font-bold text-cyan">{i + 1}</span>
                <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-on-deep">{text}</p></div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </>
  );
}
