import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Field, Submit } from "@/components/ui/form";
import { resendCode, verifyCode } from "../actions";

export const metadata: Metadata = { title: "Confirmar código" };

export default async function Page() {
  const email = (await cookies()).get("flow-email")?.value;
  if (!email) redirect("/entrar");
  return (
    <>
      <h1 className="text-4xl font-bold">Confira seu e-mail</h1>
      <p className="mt-3 mb-8 text-soft">Enviamos um código para <strong className="break-all text-ink">{email}</strong>. Ele vale por 10 minutos.</p>
      <ActionForm action={verifyCode}>
        <Field label="Código de 6 números" name="code" autoComplete="one-time-code" inputMode="numeric" maxLength={7} autoFocus
          enterKeyHint="done" className="[&_input]:text-center [&_input]:font-display [&_input]:text-3xl [&_input]:tracking-[0.35em]" />
        <Submit className="w-full">Entrar</Submit>
      </ActionForm>
      <div className="mt-6 grid gap-3">
        <ActionForm action={resendCode} className="grid gap-3"><Submit tone="quiet" className="w-full">Enviar outro código</Submit></ActionForm>
        <Link href="/entrar" className="justify-self-center py-2 text-sm font-semibold underline underline-offset-4">Usar outro e-mail</Link>
      </div>
    </>
  );
}
