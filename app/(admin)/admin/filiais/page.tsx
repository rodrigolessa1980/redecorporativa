import type { Metadata } from "next";
import { Field, Select, StatusSelect, Submit } from "@/components/ui/form";
import { FormDialog } from "@/components/ui/dialog";
import { Empty, EntityBadge, List, PageHeader, Row } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { type Branch, type Company, getStructure } from "@/lib/structure";
import { saveBranch } from "../actions";

export const metadata: Metadata = { title: "Filiais" };

function Fields({ branch, companies }: { branch?: Branch; companies: Company[] }) {
  return (
    <>
      <input type="hidden" name="id" value={branch?.id ?? ""} />
      {branch ? <input type="hidden" name="company" value={branch.company_id} />
        : <Select label="Empresa" name="company" empty="Escolha" options={companies.filter((c) => c.status === "active").map((c) => ({ value: c.id, label: c.name }))} />}
      <Field label="Nome" name="name" defaultValue={branch?.name} maxLength={120} />
      <div className="grid gap-5 sm:grid-cols-[1fr_7rem]">
        <Field label="Cidade" name="city" optional defaultValue={branch?.city ?? ""} maxLength={120} />
        <Field label="UF" name="state" required={false} defaultValue={branch?.state ?? ""} maxLength={2} autoCapitalize="characters" />
      </div>
      <StatusSelect value={branch?.status} />
      <Submit>Salvar filial</Submit>
    </>
  );
}

export default async function Page() {
  await requirePermission("structure.manage");
  const { companies, branches } = await getStructure();
  const names = new Map(companies.map((c) => [c.id, c.name]));
  return (
    <>
      <PageHeader title="Filiais" description="Unidades físicas de cada empresa.">
        <FormDialog tone="primary" size="md" trigger="Nova filial" title="Nova filial" action={saveBranch}><Fields companies={companies} /></FormDialog>
      </PageHeader>
      {branches.length === 0 ? <Empty title="Nenhuma filial ainda">Cadastre a primeira unidade para organizar os colaboradores por local.</Empty> : (
        <List label="Filiais">
          {branches.map((b) => (
            <Row key={b.id} title={b.name} badges={<EntityBadge status={b.status} />}
              meta={[names.get(b.company_id), [b.city, b.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}>
              <FormDialog trigger="Editar" label={`Editar ${b.name}`} title="Editar filial" action={saveBranch}><Fields branch={b} companies={companies} /></FormDialog>
            </Row>
          ))}
        </List>
      )}
    </>
  );
}
