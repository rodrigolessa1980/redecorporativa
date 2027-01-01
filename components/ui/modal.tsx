"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

/** Janela controlada por quem a abre. Devolve o foco ao botão de origem ao fechar. */
export function Modal({ open, onClose, title, description, children }: {
  open: boolean; onClose: () => void; title: string; description?: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className="modal" aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      {open && (
        <div className="p-6 sm:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <h2 id={id} className="text-2xl font-bold">{title}</h2>
              {description && <p className="mt-1.5 text-soft">{description}</p>}
            </div>
            <button type="button" aria-label="Fechar" onClick={() => ref.current?.close()}
              className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-sunken"><X className="size-5" aria-hidden="true" /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
