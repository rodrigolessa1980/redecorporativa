"use client";

import { X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { buttonClass, type ButtonTone } from "./button";
import { ActionForm, type FormAction } from "./form";

/** Botão que abre um formulário em janela. Fecha sozinho quando o servidor confirma. */
export function FormDialog({ trigger, label, title, description, tone = "quiet", size = "sm", action, children }: {
  trigger: React.ReactNode; label?: string; title: string; description?: string; tone?: ButtonTone; size?: "sm" | "md";
  action: FormAction; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(false);
  return (
    <>
      <button type="button" aria-label={label} className={buttonClass(tone, size)}
        onClick={() => { setDone(false); setRound((n) => n + 1); ref.current?.showModal(); }}>
        {trigger}
      </button>
      <span role="status" className="sr-only">{done ? "Alteração salva." : ""}</span>
      <dialog ref={ref} className="modal" aria-labelledby={id}
        onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
        <div className="p-6 sm:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <h2 id={id} className="text-2xl font-bold">{title}</h2>
              {description && <p className="mt-1.5 text-soft">{description}</p>}
            </div>
            <button type="button" aria-label="Fechar" onClick={() => ref.current?.close()}
              className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-sunken"><X className="size-5" aria-hidden="true" /></button>
          </div>
          {round > 0 && (
            <ActionForm key={round} action={action} onDone={() => { setDone(true); ref.current?.close(); }}>{children}</ActionForm>
          )}
        </div>
      </dialog>
    </>
  );
}
