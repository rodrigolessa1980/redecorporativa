import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm, Field, Submit } from "@/components/ui/form";
import { getAccess, stepFor } from "@/lib/auth/session";
import { requestCode } from "../actions";

export const metadata: Metadata = { title: "Entrar" };

export default async function Page() {
  const step = stepFor(await getAccess());
  if (step !== "/entrar") redirect(step);
  return (
    <>
      <h1 className="text-4xl font-bold">Que bom ver você</h1>
      <p className="mt-3 mb-8 text-soft">Digite seu e-mail corporativo. Vamos enviar um código de 6 números, sem senha para decorar.</p>
      <ActionForm action={requestCode}>
        <Field label="E-mail corporativo" name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none"
          spellCheck={false} enterKeyHint="send" placeholder="nome@suaempresa.com.br" />
        <Submit className="w-full">Receber código</Submit>
      </ActionForm>
      <p className="mt-8 text-sm text-soft">Acesso só para colaboradores. Primeiro acesso? Use este mesmo campo.</p>
    </>
  );
}
