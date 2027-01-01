"use client";

import { useState } from "react";
import { Select } from "@/components/ui/form";

type Named = { id: string; name: string; status: string };
type Props = {
  companies: Named[]; branches: (Named & { company_id: string })[];
  departments?: (Named & { company_id: string; branch_id: string | null })[];
  value?: { company?: string | null; branch?: string | null; department?: string | null }; lockCompany?: boolean;
};

const options = (list: Named[], current?: string | null) =>
  list.filter((x) => x.status === "active" || x.id === current).map((x) => ({ value: x.id, label: x.name }));

/** Empresa, filial e departamento em cascata: só oferece o que pertence à escolha anterior. */
export function PlacementFields({ companies, branches, departments, value = {}, lockCompany }: Props) {
  const [company, setCompany] = useState(value.company ?? "");
  const [branch, setBranch] = useState(value.branch ?? "");
  return (
    <>
      {lockCompany ? <input type="hidden" name="company" value={company} /> : (
        <Select label="Empresa" name="company" empty="Escolha" options={options(companies, value.company)} value={company}
          onChange={(e) => { setCompany(e.target.value); setBranch(""); }} />
      )}
      <Select label="Filial" name="branch" optional empty="Nenhuma" value={branch} onChange={(e) => setBranch(e.target.value)}
        options={options(branches.filter((b) => b.company_id === company), value.branch)} />
      {departments && (
        <Select key={`${company}-${branch}`} label="Departamento" name="department" optional empty="Nenhum" defaultValue={value.department ?? ""}
          options={options(departments.filter((d) => d.company_id === company && (!d.branch_id || d.branch_id === branch)), value.department)} />
      )}
    </>
  );
}
