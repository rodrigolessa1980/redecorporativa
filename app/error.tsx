"use client";

import { buttonClass } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="conteudo" className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-bold">Algo não carregou</h1>
      <p className="max-w-sm text-soft">Tente de novo. Se continuar, avise o suporte{error.digest ? ` e informe o código ${error.digest}` : ""}.</p>
      <button type="button" onClick={reset} className={buttonClass()}>Tentar de novo</button>
    </main>
  );
}
