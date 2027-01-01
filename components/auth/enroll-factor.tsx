"use client";

import { useState, useTransition } from "react";
import { type Enrollment, startEnrollment, verifyFactor } from "@/app/(social)/configuracoes/seguranca/actions";
import { buttonClass } from "@/components/ui/button";
import { ActionForm, Field, Notice, Submit } from "@/components/ui/form";

export function EnrollFactor() {
  const [data, setData] = useState<Enrollment | null>(null);
  const [pending, start] = useTransition();
  if (!data || "error" in data) {
    return (
      <div className="grid justify-items-start gap-4">
        <p className="text-soft">Você vai precisar de um aplicativo como Google Authenticator ou Microsoft Authenticator.</p>
        <button type="button" disabled={pending} className={buttonClass()} onClick={() => start(async () => setData(await startEnrollment()))}>Configurar</button>
        {data && <Notice tone="error">{data.error}</Notice>}
      </div>
    );
  }
  return (
    <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-start">
      {/* Imagem gerada pelo servidor de autenticação, em data URI. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={data.qr} alt="Código QR para o aplicativo autenticador" className="size-48 rounded-2xl bg-white p-2" />
      <ActionForm action={verifyFactor} className="grid max-w-sm gap-5">
        <p>Aponte a câmera do aplicativo para o código. Sem câmera? Digite esta chave:</p>
        <code className="rounded-xl bg-sunken px-4 py-3 text-sm break-all" data-testid="chave">{data.secret}</code>
        <input type="hidden" name="factor" value={data.factorId} />
        <Field label="Código mostrado no aplicativo" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} />
        <Submit className="justify-self-start">Ativar</Submit>
      </ActionForm>
    </div>
  );
}
