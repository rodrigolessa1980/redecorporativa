import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CopyInvite } from "@/components/platform/copy-invite";
import { FormDialog } from "@/components/ui/dialog";
import { Field, Submit, TextArea } from "@/components/ui/form";
import { Badge, List, PageHeader, Row } from "@/components/ui/page";
import { requirePlatform } from "@/lib/auth/session";
import { type ClientDetail, platform } from "@/lib/platform";
import { formatDate } from "@/lib/structure";
import { fixFirstAccess, renameClient, setClientStatus } from "../../../actions";

export const metadata: Metadata = { title: "Cliente" };

const ACTIONS: Record<string, string> = {
  "client.created": "Cliente cadastrado", "client.renamed": "Nome alterado", "client.suspended": "Acesso suspenso",
  "client.reactivated": "Acesso reativado", "client.first_access": "Primeiro administrador corrigido",
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatform();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const c = await platform<ClientDetail | null>("platform_client", { p_id: id });
  if (!c) notFound();
  const off = c.status === "inactive";
  const hidden = <input type="hidden" name="id" value={c.id} />;
  const numbers = [[c.companies, c.companies === 1 ? "empresa" : "empresas"], [c.roster, c.roster === 1 ? "colaborador na lista" : "colaboradores na lista"], [c.accounts, c.accounts === 1 ? "conta ativa" : "contas ativas"]];
  return (
    <>
      <Link href="/plataforma" className="mb-4 inline-block py-2 text-sm font-semibold underline underline-offset-4">Todos os clientes</Link>
      <PageHeader title={c.name} description={`Cliente desde ${formatDate(c.created_at).split(",")[0]}.`}>
        <FormDialog trigger="Alterar nome" title="Alterar nome" action={renameClient} size="md">{hidden}<Field label="Nome" name="name" defaultValue={c.name} maxLength={120} /><Submit>Salvar nome</Submit></FormDialog>
        <FormDialog trigger={off ? "Reativar" : "Suspender"} title={off ? `Reativar ${c.name}` : `Suspender ${c.name}`} action={setClientStatus} tone={off ? "primary" : "danger"} size="md"
          description={off ? "Todas as pessoas voltam a entrar, com tudo como estava." : "Todas as pessoas deste cliente perdem o acesso na hora. Nada é apagado, e você pode reativar quando quiser."}>
          {hidden}<input type="hidden" name="status" value={off ? "active" : "inactive"} />
          <TextArea label="Motivo" name="reason" minLength={5} maxLength={500} hint="O administrador do cliente também vê este motivo no histórico dele." />
          <Submit tone={off ? "primary" : "danger"}>{off ? "Reativar acesso" : "Suspender acesso"}</Submit>
        </FormDialog>
      </PageHeader>

      {off && <p className="mb-6 rounded-card bg-danger-soft px-6 py-5 font-semibold text-danger">Acesso suspenso. Ninguém deste cliente consegue entrar.</p>}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-6 sm:p-8">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold">{c.admin?.pending ? "Primeiro acesso" : "Quem começou a rede"}</h2>
            {c.admin?.pending ? <Badge tone="amber">Falta entrar</Badge> : <Badge tone="good">Já entrou</Badge>}
          </div>
          {c.admin && <><p className="font-semibold">{c.admin.name}</p><p className="break-words text-soft">{c.admin.email}</p></>}
          {c.admin?.pending ? (
            <>
              <p className="mt-4 text-soft">O sistema não envia convite sozinho. Copie a mensagem e mande por e-mail ou WhatsApp.</p>
              <div className="mt-5 flex flex-wrap gap-2">
                <CopyInvite name={c.admin.name} email={c.admin.email} client={c.name} />
                <FormDialog trigger="Corrigir dados" title="Corrigir primeiro acesso" description="Disponível até o administrador entrar." action={fixFirstAccess}>
                  {hidden}
                  <Field label="Domínio de e-mail" name="domain" defaultValue={c.admin.email.split("@")[1]} maxLength={254} autoCapitalize="none" spellCheck={false} />
                  <Field label="Nome do administrador" name="admin_name" defaultValue={c.admin.name} maxLength={160} />
                  <Field label="E-mail do administrador" name="admin_email" type="email" defaultValue={c.admin.email} autoCapitalize="none" spellCheck={false} />
                  <Submit>Salvar correção</Submit>
                </FormDialog>
              </div>
            </>
          ) : <p className="mt-4 text-soft">Domínios, empresas, pessoas e papéis agora são cuidados pelo próprio cliente.</p>}
        </section>
        <section className="card p-6 sm:p-8">
          <h2 className="text-xl font-bold">Uso</h2>
          <dl className="mt-4 grid gap-3">
            {numbers.map(([n, label]) => <div key={label} className="flex flex-row-reverse items-baseline justify-end gap-3"><dt className="text-soft">{label}</dt><dd className="min-w-10 font-display text-3xl font-bold text-accent">{n}</dd></div>)}
          </dl>
          <p className="mt-5 text-sm break-words text-soft">{c.domains.map((d) => `@${d}`).join(", ") || "Sem domínio ativo"}</p>
        </section>
      </div>
      <p className="mt-6 text-sm text-soft">Publicações e perfis deste cliente não aparecem aqui. A plataforma só enxerga o cadastro e estes totais.</p>

      {c.history.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-xl font-bold">Histórico</h2>
          <List label="Histórico">
            {c.history.map((h) => (
              <Row key={h.id} title={<>{ACTIONS[h.action] ?? h.action}{h.target_label && <span className="font-normal">: {h.target_label}</span>}</>}
                meta={<>por {h.actor_email}{h.details.from && <><br />Antes: {h.details.from}</>}{h.details.reason && <><br />Motivo: {h.details.reason}</>}</>}>
                <time dateTime={h.created_at} className="text-sm text-soft">{formatDate(h.created_at)}</time>
              </Row>
            ))}
          </List>
        </section>
      )}
    </>
  );
}
