import type { Metadata } from "next";
import { PlacementFields } from "@/components/admin/placement-fields";
import { Field, StatusSelect, Submit } from "@/components/ui/form";
import { FormDialog } from "@/components/ui/dialog";
import { Empty, EntityBadge, List, PageHeader, Row } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { type Department, getStructure, type Structure } from "@/lib/structure";
import { saveDepartment } from "../actions";

export const metadata: Metadata = { title: "Departamentos" };

function Fields({ dept, structure: { companies, branches } }: { dept?: Department; structure: Structure }) {
  return (
    <>
      <input type="hidden" name="id" value={dept?.id ?? ""} />
      <Field label="Nome" name="name" defaultValue={dept?.name} maxLength={120} />
      <PlacementFields companies={companies} branches={branches} lockCompany={Boolean(dept)} value={{ company: dept?.company_id, branch: dept?.branch_id }} />
      <StatusSelect value={dept?.status} />
      <Submit>Salvar departamento</Submit>
    </>
  );
}

export default async function Page() {
  await requirePermission("structure.manage");
  const structure = await getStructure();
  const name = (list: { id: string; name: string }[], id: string | null) => list.find((x) => x.id === id)?.name;
  return (
    <>
      <PageHeader title="Departamentos" description="Sem filial, o departamento vale para a empresa inteira.">
        <FormDialog tone="primary" size="md" trigger="Novo departamento" title="Novo departamento" action={saveDepartment}><Fields structure={structure} /></FormDialog>
      </PageHeader>
      {structure.departments.length === 0 ? <Empty title="Nenhum departamento ainda">Cadastre os setores para classificar os colaboradores.</Empty> : (
        <List label="Departamentos">
          {structure.departments.map((d) => (
            <Row key={d.id} title={d.name} badges={<EntityBadge status={d.status} />}
              meta={[name(structure.companies, d.company_id), name(structure.branches, d.branch_id) ?? "Empresa inteira"].join(" · ")}>
              <FormDialog trigger="Editar" label={`Editar ${d.name}`} title="Editar departamento" action={saveDepartment}><Fields dept={d} structure={structure} /></FormDialog>
            </Row>
          ))}
        </List>
      )}
    </>
  );
}
