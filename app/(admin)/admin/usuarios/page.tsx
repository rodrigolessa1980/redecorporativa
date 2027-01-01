import type { Metadata } from "next";
import Link from "next/link";
import { PlacementFields } from "@/components/admin/placement-fields";
import { Field, Submit, TextArea } from "@/components/ui/form";
import { FormDialog } from "@/components/ui/dialog";
import { buttonClass } from "@/components/ui/button";
import { Badge, Empty, List, PageHeader, Row } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { formatDate, getStructure } from "@/lib/structure";
import { createClient } from "@/lib/supabase/server";
import { approveMembership, setMembership } from "../actions";

export const metadata: Metadata = { title: "Contas" };

const TABS = [["", "Todas"], ["pending", "Pendentes"], ["active", "Ativas"], ["suspended", "Suspensas"], ["terminated", "Encerradas"]] as const;
const LABEL: Record<string, { text: string; tone: "green" | "amber" | "red" | "gray" }> = {
  pending: { text: "Pendente", tone: "amber" }, active: { text: "Ativa", tone: "green" },
  suspended: { text: "Suspensa", tone: "red" }, terminated: { text: "Encerrada", tone: "gray" },
};
type Account = {
  id: string; email: string; status: string; created_at: string; requested_name: string | null; requested_registration: string | null;
  requested_company_id: string | null; employee_roster: { full_name: string; company_id: string } | null;
};
const PAGE = 50;

function Reason({ user, status, children }: { user: string; status: string; children: React.ReactNode }) {
  return (
    <>
      <input type="hidden" name="user" value={user} /><input type="hidden" name="status" value={status} />
      <TextArea label="Motivo" name="reason" minLength={5} maxLength={500} hint="Fica registrado na auditoria. Não inclua dados de saúde nem questões disciplinares." />
      {children}
    </>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ situacao?: string; antes?: string }> }) {
  const me = await requirePermission("members.read");
  const { situacao = "", antes } = await searchParams;
  const db = await createClient();
  let query = db.from("users")
    .select("id, email, status, created_at, requested_name, requested_registration, requested_company_id, employee_roster(full_name, company_id)")
    .order("created_at", { ascending: false }).limit(PAGE + 1);
  if (situacao in LABEL) query = query.eq("status", situacao);
  if (antes && !Number.isNaN(Date.parse(antes))) query = query.lt("created_at", antes);
  const [structure, { data, error }] = await Promise.all([getStructure(), query.returns<Account[]>()]);
  if (error) throw new Error("Falha ao carregar as contas");
  const accounts = data.slice(0, PAGE);
  const manage = "members.manage" in me.permissions;
  const company = (id?: string | null) => structure.companies.find((c) => c.id === id)?.name;
  return (
    <>
      <PageHeader title="Contas" description="Quem já entrou pela primeira vez. Suspender tem efeito imediato, mesmo em sessões abertas." />
      <nav aria-label="Filtrar por situação" className="mb-5 flex flex-wrap gap-1.5">
        {TABS.map(([value, label]) => (
          <Link key={value} href={value ? `?situacao=${value}` : "?"} aria-current={situacao === value ? "page" : undefined}
            className="inline-flex min-h-11 items-center rounded-full px-4 font-semibold text-soft hover:bg-sunken aria-[current=page]:bg-action aria-[current=page]:text-on-action">{label}</Link>
        ))}
      </nav>
      {accounts.length === 0 ? <Empty title="Nenhuma conta nesta situação" /> : (
        <List label="Contas">
          {accounts.map((a) => {
            const name = a.employee_roster?.full_name ?? a.requested_name ?? a.email;
            return (
              <Row key={a.id} title={name} badges={<Badge tone={LABEL[a.status].tone}>{LABEL[a.status].text}</Badge>}
                meta={<>{a.email}<br />{[company(a.employee_roster?.company_id ?? a.requested_company_id), a.status === "pending" && a.requested_registration && `matrícula informada: ${a.requested_registration}`, `primeiro acesso em ${formatDate(a.created_at)}`].filter(Boolean).join(" · ")}</>}>
                {manage && a.id !== me.user_id && (
                  <>
                    {a.status === "pending" && (
                      <FormDialog tone="primary" trigger="Aprovar" label={`Aprovar ${name}`} title="Confirmar vínculo" action={approveMembership}
                        description="Confira com o RH antes. Ter o e-mail da empresa não prova, sozinho, que o vínculo está ativo.">
                        <input type="hidden" name="user" value={a.id} />
                        <Field label="Nome completo" name="full_name" defaultValue={a.requested_name ?? ""} maxLength={160} />
                        <PlacementFields {...structure} value={{ company: a.requested_company_id }} />
                        <Field label="Cargo" name="job_title" optional maxLength={120} />
                        <Field label="Matrícula" name="registration" optional defaultValue={a.requested_registration ?? ""} maxLength={40} />
                        <TextArea label="Como o vínculo foi confirmado" name="reason" minLength={5} maxLength={500} />
                        <Submit>Aprovar acesso</Submit>
                      </FormDialog>
                    )}
                    {a.status === "active" && (
                      <FormDialog tone="subtle" trigger="Suspender" label={`Suspender ${name}`} title={`Suspender ${name}`} action={setMembership} description="A pessoa perde o acesso na hora e pode ser reativada depois.">
                        <Reason user={a.id} status="suspended"><Submit tone="danger">Suspender</Submit></Reason>
                      </FormDialog>
                    )}
                    {a.status === "suspended" && (
                      <FormDialog trigger="Reativar" label={`Reativar ${name}`} title={`Reativar ${name}`} action={setMembership}>
                        <Reason user={a.id} status="active"><Submit>Reativar</Submit></Reason>
                      </FormDialog>
                    )}
                    {a.status === "pending" && (
                      <FormDialog tone="subtle" trigger="Recusar" label={`Recusar ${name}`} title="Recusar acesso" action={setMembership}>
                        <Reason user={a.id} status="terminated"><Submit tone="danger">Recusar</Submit></Reason>
                      </FormDialog>
                    )}
                  </>
                )}
              </Row>
            );
          })}
        </List>
      )}
      {data.length > PAGE && <Link className={`${buttonClass("quiet")} mt-5`} href={`?${new URLSearchParams({ situacao, antes: accounts[PAGE - 1].created_at })}`}>Próxima página</Link>}
    </>
  );
}
