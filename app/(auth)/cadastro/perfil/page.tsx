import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ProfileFields } from "@/components/auth/profile-fields";
import { ActionForm, Submit } from "@/components/ui/form";
import { requireStep, type SessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { completeProfile } from "../../actions";

export const metadata: Metadata = { title: "Seu perfil" };

export default async function Page() {
  await requireStep("/cadastro/perfil");
  const supabase = await createClient();
  const me = (await supabase.rpc("my_context")).data as SessionContext | null;
  if (!me) redirect("/entrar");
  return (
    <>
      <h1 className="text-4xl font-bold">Como podemos chamar você?</h1>
      <p className="mt-3 mb-8 text-soft">Só o nome é necessário. Você pode mudar tudo depois.</p>
      <ActionForm action={completeProfile}>
        <ProfileFields me={me} />
        <Submit className="w-full">Entrar no FLOW Connect</Submit>
      </ActionForm>
    </>
  );
}
