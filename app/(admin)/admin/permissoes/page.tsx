import type { Metadata } from "next";
import { Field, Select, Submit, TextArea } from "@/components/ui/form";
import { FormDialog } from "@/components/ui/dialog";
import { Badge, List, PageHeader, Row } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { getStructure, orgWide } from "@/lib/structure";
import { createClient } from "@/lib/supabase/server";
import { assignRole, revokeRole, saveRole } from "../actions";

export const metadata: Metadata = { title: "Papéis e permissões" };

type Permission = { key: string; label: string; description: string };
type Role = { id: string; org_id: string | null; key: string; name: string; description: string | null; role_permissions: { permission_key: string }[] };
type Assignment = { id: string; user_id: string; company_id: string | null; roles: { name: string; key: string }; users: { email: string; employee_roster: { full_name: string } | null } };
type Person = { id: string; email: string; employee_roster: { full_name: string } | null };

function RoleFields({ role, permissions, held }: { role?: Role; permissions: Permission[]; held: (key: string) => boolean }) {
  const on = new Set(role?.role_permissions.map((p) => p.permission_key));
  return (
    <>
      <input type="hidden" name="id" value={role?.id ?? ""} />
      <Field label="Nome" name="name" defaultValue={role?.name} maxLength={60} placeholder="Comunicação Interna" />
      <TextArea label="Descrição" name="description" optional defaultValue={role?.description ?? ""} maxLength={240} />
      <fieldset>
        <legend className="text-sm font-semibold">O que este papel pode fazer</legend>
        <div className="mt-2 grid gap-1">
          {permissions.filter((p) => held(p.key)).map((p) => (
            <label key={p.key} className="flex items-start gap-3 rounded-xl px-2 py-2 hover:bg-sunken">
              <input type="checkbox" name="permissions" value={p.key} defaultChecked={on.has(p.key)} className="mt-1 size-5 shrink-0" />
              <span><span className="font-semibold">{p.label}</span><br /><span className="text-sm text-soft">{p.description}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <Submit>Salvar papel</Submit>
    </>
  );
}

export default async function Page() {
  const me = await requirePermission("roles.assign", "roles.manage");
  const db = await createClient();
  const [structure, permissions, roles, assignments, people] = await Promise.all([
    getStructure(),
    db.from("permissions").select("key, label, description").order("label").returns<Permission[]>(),
    db.from("roles").select("id, org_id, key, name, description, role_permissions(permission_key)").order("name").returns<Role[]>(),
    db.from("user_roles").select("id, user_id, company_id, roles!inner(name, key), users(email, employee_roster(full_name))").neq("roles.key", "colaborador").order("created_at").returns<Assignment[]>(),
    db.from("users").select("id, email, employee_roster(full_name)").eq("status", "active").order("email").limit(1000).returns<Person[]>(),
  ]);
  if (permissions.error || roles.error || assignments.error || people.error) throw new Error("Falha ao carregar os papéis");
  const assign = "roles.assign" in me.permissions, wide = orgWide(me, "roles.assign"), manage = orgWide(me, "roles.manage");
  const labels = new Map(permissions.data.map((p) => [p.key, p.label]));
  const held = (key: string) => me.permissions[key as keyof typeof me.permissions] === true;
  return (
    <>
      <PageHeader title="Papéis e permissões" description="Todo colaborador já tem o acesso padrão. Aqui ficam só os acessos a mais, e ninguém concede uma permissão que não possui.">
        {assign && (
          <FormDialog tone="primary" size="md" trigger="Atribuir papel" title="Atribuir papel" action={assignRole}>
            <Select label="Pessoa" name="user" empty="Escolha" options={people.data.filter((p) => p.id !== me.user_id).map((p) => ({ value: p.id, label: `${p.employee_roster?.full_name ?? ""} (${p.email})` }))} />
            <Select label="Papel" name="role" empty="Escolha" options={roles.data.filter((r) => r.key !== "colaborador").map((r) => ({ value: r.id, label: r.name }))} />
            <Select label="Onde vale" name="company" optional={wide} empty={wide ? "Toda a organização" : "Escolha"} options={structure.companies.map((c) => ({ value: c.id, label: c.name }))} />
            <Submit>Atribuir</Submit>
          </FormDialog>
        )}
      </PageHeader>
      <h2 className="mb-3 text-xl font-bold">Quem tem acesso a mais</h2>
      <List label="Papéis atribuídos">
        {assignments.data.map((a) => {
          const name = a.users?.employee_roster?.full_name ?? a.users?.email ?? "Colaborador";
          return (
            <Row key={a.id} title={name} meta={a.users?.email}
              badges={<><Badge tone="green">{a.roles.name}</Badge><Badge>{structure.companies.find((c) => c.id === a.company_id)?.name ?? "Toda a organização"}</Badge></>}>
              {assign && a.user_id !== me.user_id && (
                <FormDialog tone="subtle" trigger="Retirar" label={`Retirar ${a.roles.name} de ${name}`} title={`Retirar ${a.roles.name}?`} description={`${name} perde essas permissões na hora.`} action={revokeRole}>
                  <input type="hidden" name="assignment" value={a.id} /><Submit tone="danger">Retirar papel</Submit>
                </FormDialog>
              )}
            </Row>
          );
        })}
      </List>
      <div className="mt-10 mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Papéis disponíveis</h2>
        {manage && <FormDialog trigger="Criar papel" title="Novo papel" action={saveRole}><RoleFields permissions={permissions.data} held={held} /></FormDialog>}
      </div>
      <List label="Papéis disponíveis">
        {roles.data.map((r) => (
          <Row key={r.id} title={r.name} badges={r.org_id ? <Badge tone="green">Personalizado</Badge> : <Badge>Padrão</Badge>}
            meta={<>{r.description}{r.role_permissions.length > 0 && <>{r.description && <br />}{r.role_permissions.map((p) => labels.get(p.permission_key)).join(", ")}</>}</>}>
            {manage && r.org_id && <FormDialog trigger="Editar" label={`Editar ${r.name}`} title="Editar papel" action={saveRole}><RoleFields role={r} permissions={permissions.data} held={held} /></FormDialog>}
          </Row>
        ))}
      </List>
    </>
  );
}
