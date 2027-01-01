import type { Metadata } from "next";
import { ActionForm, Field, Select, Submit } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { saveOrganization } from "../actions";

export const metadata: Metadata = { title: "Organização" };
const ZONES = ["America/Sao_Paulo", "America/Manaus", "America/Cuiaba", "America/Belem", "America/Fortaleza", "America/Rio_Branco", "America/Noronha"];

export default async function Page() {
  await requirePermission("org.manage");
  const db = await createClient();
  const { data } = await db.from("organizations").select("name, timezone").single();
  if (!data) throw new Error("Falha ao carregar a organização");
  return (
    <>
      <PageHeader title="Organização" description="O grupo que reúne todas as empresas. Dados de uma organização nunca aparecem em outra." />
      <section className="card p-6 sm:p-8">
        <ActionForm action={saveOrganization} className="grid max-w-xl gap-5">
          <Field label="Nome" name="name" defaultValue={data.name} maxLength={120} />
          <Select label="Fuso horário" name="timezone" defaultValue={data.timezone}
            options={[...new Set([data.timezone, ...ZONES])].map((z) => ({ value: z, label: z.replace("America/", "").replaceAll("_", " ") }))} />
          <Submit className="justify-self-start">Salvar</Submit>
        </ActionForm>
      </section>
    </>
  );
}
