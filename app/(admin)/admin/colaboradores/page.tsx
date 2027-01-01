import type { Metadata } from "next";
import Link from "next/link";
import { PlacementFields } from "@/components/admin/placement-fields";
import { buttonClass } from "@/components/ui/button";
import { ActionForm, Field, Select, Submit, TextArea } from "@/components/ui/form";
import { FormDialog } from "@/components/ui/dialog";
import { Badge, Empty, List, PageHeader, Row } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { getStructure, type Structure } from "@/lib/structure";
import { createClient } from "@/lib/supabase/server";
import { importRoster, saveRoster, setRosterStatus } from "../actions";

export const metadata: Metadata = { title: "Colaboradores" };
const PAGE = 50;

type Person = {
  id: string; full_name: string; work_email: string; registration_number: string | null; job_title: string | null; hired_on: string | null;
  status: string; company_id: string; branch_id: string | null; department_id: string | null; users: { id: string; status: string }[];
};

function Fields({ person, structure }: { person?: Person; structure: Structure }) {
  return (
    <>
      <input type="hidden" name="id" value={person?.id ?? ""} />
      <Field label="Nome completo" name="full_name" defaultValue={person?.full_name} maxLength={160} />
      <Field label="E-mail corporativo" name="email" type="email" defaultValue={person?.work_email} readOnly={Boolean(person?.users.length)} autoCapitalize="none"
        hint={person?.users.length ? "Não muda depois que a conta existe." : undefined} />
      <PlacementFields {...structure} value={{ company: person?.company_id, branch: person?.branch_id, department: person?.department_id }} />
      <Field label="Cargo" name="job_title" optional defaultValue={person?.job_title ?? ""} maxLength={120} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Matrícula" name="registration" optional defaultValue={person?.registration_number ?? ""} maxLength={40} />
        <Field label="Admissão" name="hired_on" type="date" optional defaultValue={person?.hired_on ?? ""} />
      </div>
      <Submit>Salvar colaborador</Submit>
    </>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ busca?: string; nome?: string; id?: string }> }) {
  const me = await requirePermission("members.read");
  const params = await searchParams;
  const db = await createClient();
  let query = db.from("employee_roster")
    .select("id, full_name, work_email, registration_number, job_title, hired_on, status, company_id, branch_id, department_id, users(id, status)")
    .order("full_name").order("id").limit(PAGE + 1);
  // Aspas protegem o texto dentro do filtro do PostgREST; % e _ viram texto comum.
  const quote = (v: string) => `"${v.replace(/[\\"]/g, "\\$&")}"`;
  const search = params.busca?.trim().slice(0, 80);
  if (search) {
    const like = quote(`%${search.replace(/[\\%_]/g, "\\$&")}%`);
    query = query.or(`full_name.ilike.${like},work_email.ilike.${like},registration_number.ilike.${like}`);
  }
  if (params.nome && params.id && /^[0-9a-f-]{36}$/.test(params.id)) {
    query = query.or(`full_name.gt.${quote(params.nome)},and(full_name.eq.${quote(params.nome)},id.gt.${params.id})`);
  }
  const [structure, { data, error }] = await Promise.all([getStructure(), query.returns<Person[]>()]);
  if (error) throw new Error("Falha ao carregar os colaboradores");
  const people = data.slice(0, PAGE);
  const last = data.length > PAGE ? people[people.length - 1] : null;
  const manage = "members.manage" in me.permissions;
  const name = (list: { id: string; name: string }[], id: string | null) => list.find((x) => x.id === id)?.name;

  return (
    <>
      <PageHeader title="Colaboradores" description="A lista oficial. Quem está ativo aqui entra sozinho com o e-mail corporativo; os demais dependem de aprovação.">
        {manage && (
          <>
            <FormDialog size="md" trigger="Adicionar" title="Novo colaborador" action={saveRoster}><Fields structure={structure} /></FormDialog>
            <details className="group relative">
              <summary className={`${buttonClass()} list-none`}>Importar planilha</summary>
              <div className="card absolute right-0 z-10 mt-2 w-[min(26rem,calc(100vw-2rem))] p-6 max-sm:right-auto max-sm:left-0">
                <p className="mb-4 text-sm text-soft">CSV com as colunas <strong>nome</strong> e <strong>email</strong>. Também lemos matricula, filial, departamento, cargo e admissao. Quem não está no arquivo continua como está.</p>
                <ActionForm action={importRoster}>
                  <Select label="Empresa" name="company" empty="Escolha" options={structure.companies.filter((c) => c.status === "active").map((c) => ({ value: c.id, label: c.name }))} />
                  <Field label="Arquivo" name="file" type="file" accept=".csv,text/csv" />
                  <Submit>Importar</Submit>
                </ActionForm>
              </div>
            </details>
          </>
        )}
      </PageHeader>
      <search>
        <form className="mb-5 flex gap-2">
          <input type="search" name="busca" aria-label="Buscar por nome, e-mail ou matrícula" placeholder="Nome, e-mail ou matrícula" defaultValue={search} className="field max-w-md" />
          <button className={buttonClass("quiet")}>Buscar</button>
        </form>
      </search>
      {people.length === 0 ? <Empty title="Ninguém por aqui">{search ? "Nenhum colaborador corresponde à busca." : "Importe a planilha do RH ou adicione a primeira pessoa."}</Empty> : (
        <List label="Colaboradores">
          {people.map((p) => (
            <Row key={p.id} title={p.full_name}
              meta={<>{p.work_email}<br />{[p.job_title, name(structure.departments, p.department_id), name(structure.branches, p.branch_id), name(structure.companies, p.company_id)].filter(Boolean).join(" · ")}</>}
              badges={<>
                {p.status !== "active" && <Badge>Vínculo inativo</Badge>}
                {p.status === "active" && !p.users.length && <Badge>Ainda não entrou</Badge>}
                {p.status === "active" && p.users[0]?.status === "active" && <Badge tone="green">Conta ativa</Badge>}
                {p.users[0]?.status === "suspended" && <Badge tone="amber">Suspenso</Badge>}
              </>}>
              {manage && (
                <>
                  <FormDialog trigger="Editar" label={`Editar ${p.full_name}`} title="Editar colaborador" action={saveRoster}><Fields person={p} structure={structure} /></FormDialog>
                  {p.users[0]?.id === me.user_id ? null : p.status === "active" ? (
                    <FormDialog tone="subtle" trigger="Desligar" label={`Desligar ${p.full_name}`} title={`Desligar ${p.full_name}`} action={setRosterStatus}
                      description="O acesso termina na hora em todos os aparelhos e os papéis administrativos são retirados.">
                      <input type="hidden" name="roster" value={p.id} /><input type="hidden" name="status" value="inactive" />
                      <TextArea label="Motivo" name="reason" minLength={5} maxLength={500} hint="Fica registrado na auditoria. Não inclua dados de saúde nem questões disciplinares." />
                      <Submit tone="danger">Desligar</Submit>
                    </FormDialog>
                  ) : (
                    <FormDialog trigger="Reativar" label={`Reativar ${p.full_name}`} title={`Reativar ${p.full_name}`} action={setRosterStatus} description="A pessoa volta como colaboradora, sem papéis administrativos.">
                      <input type="hidden" name="roster" value={p.id} /><input type="hidden" name="status" value="active" />
                      <TextArea label="Motivo" name="reason" minLength={5} maxLength={500} />
                      <Submit>Reativar</Submit>
                    </FormDialog>
                  )}
                </>
              )}
            </Row>
          ))}
        </List>
      )}
      {last && (
        <Link className={`${buttonClass("quiet")} mt-5`} href={`?${new URLSearchParams({ ...(search ? { busca: search } : {}), nome: last.full_name, id: last.id })}`}>Próxima página</Link>
      )}
    </>
  );
}
