import type { Metadata } from "next";
import { saveProfile } from "@/app/(auth)/actions";
import { ProfileFields } from "@/components/auth/profile-fields";
import { ActionForm, Submit } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { ThemeChoice } from "@/components/ui/theme-choice";
import { requireMember } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Meu perfil" };

export default async function Page() {
  const me = await requireMember();
  return (
    <>
      <PageHeader title="Meu perfil" description="Apelido e biografia são opcionais. Cargo, empresa e setor são mantidos pelo RH." />
      <div className="grid gap-6">
        <section className="card p-6 sm:p-8">
          <ActionForm action={saveProfile} className="grid max-w-xl gap-5">
            <ProfileFields me={me} />
            <Submit className="justify-self-start">Salvar perfil</Submit>
          </ActionForm>
        </section>
        <section className="card p-6 sm:p-8">
          <h2 className="mb-4 text-xl font-bold">Aparência</h2>
          <ThemeChoice />
        </section>
      </div>
    </>
  );
}
