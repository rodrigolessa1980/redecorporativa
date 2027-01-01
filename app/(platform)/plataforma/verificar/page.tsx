import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/app/(auth)/actions";
import { verifyFactor } from "@/app/(social)/configuracoes/seguranca/actions";
import { EnrollFactor } from "@/components/auth/enroll-factor";
import { Logo } from "@/components/brand/logo";
import { ActionForm, Field, Submit } from "@/components/ui/form";
import { getAccess, stepFor } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Verificação em duas etapas" };

export default async function Page() {
  const access = await getAccess();
  if (!access.platform) redirect(stepFor(access));
  if (access.aal === "aal2") redirect("/plataforma");
  const db = await createClient();
  const { data, error } = await db.auth.mfa.listFactors();
  if (error) throw new Error("Falha ao consultar a segunda etapa");
  const factor = data.totp[0];
  return (
    <main id="conteudo" className="mx-auto grid min-h-dvh max-w-2xl content-center gap-8 px-4 py-10">
      <Logo />
      <section className="card p-6 sm:p-10">
        <h1 className="text-3xl font-bold sm:text-4xl">{factor ? "Confirme que é você" : "Proteja a plataforma"}</h1>
        <p className="mt-3 mb-8 text-soft">
          {factor ? "Abra seu aplicativo autenticador e digite o código do FLOW Connect." : "Esta área administra todos os clientes. Por isso, além do código por e-mail, ela pede um segundo código do seu celular."}
        </p>
        {factor ? (
          <ActionForm action={verifyFactor} className="grid max-w-sm gap-5">
            <input type="hidden" name="factor" value={factor.id} />
            <Field label="Código do aplicativo autenticador" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus />
            <Submit className="justify-self-start">Confirmar</Submit>
          </ActionForm>
        ) : <EnrollFactor />}
      </section>
      <form action={signOut}><button className="py-2 text-sm font-semibold underline underline-offset-4">Sair</button></form>
    </main>
  );
}
