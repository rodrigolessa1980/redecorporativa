import type { Metadata } from "next";
import { Field, StatusSelect, Submit } from "@/components/ui/form";
import { FormDialog } from "@/components/ui/dialog";
import { EntityBadge, List, PageHeader, Row } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { getStructure, orgWide } from "@/lib/structure";
import { saveCompany } from "../actions";

export const metadata: Metadata = { title: "Empresas" };

function Fields({ id = "", name = "", status }: { id?: string; name?: string; status?: string }) {
  return (<><input type="hidden" name="id" value={id} /><Field label="Nome" name="name" defaultValue={name} maxLength={120} /><StatusSelect value={status} /><Submit>Salvar empresa</Submit></>);
}

export default async function Page() {
  const me = await requirePermission("structure.manage");
  const { companies, branches, departments } = await getStructure();
  return (
    <>
      <PageHeader title="Empresas" description="Inativar uma empresa bloqueia na hora o acesso de todos os colaboradores dela.">
        {orgWide(me, "structure.manage") && <FormDialog tone="primary" size="md" trigger="Nova empresa" title="Nova empresa" action={saveCompany}><Fields /></FormDialog>}
      </PageHeader>
      <List label="Empresas">
        {companies.map((c) => {
          const b = branches.filter((x) => x.company_id === c.id).length, d = departments.filter((x) => x.company_id === c.id).length;
          return (
            <Row key={c.id} title={c.name} badges={<EntityBadge status={c.status} />}
              meta={`${b} ${b === 1 ? "filial" : "filiais"} e ${d} ${d === 1 ? "departamento" : "departamentos"}`}>
              <FormDialog trigger="Editar" label={`Editar ${c.name}`} title="Editar empresa" action={saveCompany}><Fields {...c} /></FormDialog>
            </Row>
          );
        })}
      </List>
    </>
  );
}
