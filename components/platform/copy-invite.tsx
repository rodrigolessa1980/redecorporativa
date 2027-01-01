"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/ui/button";

export function CopyInvite({ name, email, client }: { name: string; email: string; client: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    const text = `Olá, ${name.split(" ")[0]}! O FLOW Connect de ${client} está pronto.\n\nAcesse ${window.location.origin}/entrar e digite ${email}. Você recebe um código de 6 números por e-mail e entra como administrador.`;
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }
  const Icon = state === "copied" ? Check : Copy;
  return (
    <>
      <button type="button" onClick={copy} className={buttonClass("primary", "sm")}><Icon className="size-4" aria-hidden="true" />{state === "copied" ? "Convite copiado" : "Copiar convite"}</button>
      <span role="status" className={state === "failed" ? "self-center text-sm text-danger" : "sr-only"}>
        {state === "copied" ? "Convite copiado." : state === "failed" ? "O navegador não deixou copiar." : ""}
      </span>
    </>
  );
}
