"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { startTransition, useActionState, useEffect, useId, useRef } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, type ButtonTone } from "./button";

export type FormState = { ok?: string; error?: string; at?: number } | null;
export type FormAction = (state: FormState, data: FormData) => Promise<FormState>;

export function Notice({ tone, children }: { tone: "ok" | "error"; children: React.ReactNode }) {
  const Icon = tone === "ok" ? CircleCheck : CircleAlert;
  return (
    <p role={tone === "ok" ? "status" : "alert"}
      className={`flex gap-2.5 rounded-2xl px-4 py-3 text-sm leading-relaxed ${tone === "ok" ? "bg-tint text-ink" : "bg-danger-soft text-danger"}`}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** Mantém o que foi digitado quando o servidor recusa e funciona também sem JavaScript. */
export function ActionForm({ action, children, className = "grid gap-5", onDone }: {
  action: FormAction; children: React.ReactNode; className?: string; onDone?: () => void;
}) {
  const [state, run, pending] = useActionState(action, null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => { if (state?.ok) done.current?.(); }, [state]);
  return (
    <form action={run} className={className} aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
        startTransition(() => run(data));
      }}>
      {children}
      {pending && <PendingFlag />}
      {state?.error && <Notice tone="error">{state.error}</Notice>}
      {state?.ok && !onDone && <Notice tone="ok">{state.ok}</Notice>}
    </form>
  );
}

const PendingFlag = () => <span className="sr-only" role="status">Enviando…</span>;

export function Submit({ children, tone = "primary", className = "" }: { children: React.ReactNode; tone?: ButtonTone; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${buttonClass(tone)} group ${className}`}>
      <LoaderCircle className="hidden size-4 animate-spin group-disabled:block in-aria-busy:block" aria-hidden="true" />
      {children}
    </button>
  );
}

type FieldProps = { label: string; hint?: string; optional?: boolean };

export function Field({ label, hint, optional, className = "", ...input }: FieldProps & React.ComponentProps<"input">) {
  const id = useId();
  return (
    <div className={`grid content-start gap-1.5 ${className}`}>
      <Label id={id} label={label} optional={optional} />
      <input id={id} className="field" required={!optional} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="text-sm text-soft">{hint}</p>}
    </div>
  );
}

export function TextArea({ label, hint, optional, ...input }: FieldProps & React.ComponentProps<"textarea">) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Label id={id} label={label} optional={optional} />
      <textarea id={id} className="field grow min-h-24" rows={3} required={!optional} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="text-sm text-soft">{hint}</p>}
    </div>
  );
}

export function Select({ label, hint, optional, options, empty, className = "", ...input }: FieldProps & React.ComponentProps<"select"> & {
  options: { value: string; label: string }[]; empty?: string;
}) {
  const id = useId();
  return (
    <div className={`grid content-start gap-1.5 ${className}`}>
      <Label id={id} label={label} optional={optional} />
      <select id={id} className="field" required={!optional} aria-describedby={hint ? `${id}-hint` : undefined} {...input}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <p id={`${id}-hint`} className="text-sm text-soft">{hint}</p>}
    </div>
  );
}

function Label({ id, label, optional }: { id: string; label: string; optional?: boolean }) {
  return (
    <label htmlFor={id} className="text-sm font-semibold">
      {label} {optional && <span className="font-normal text-soft">(opcional)</span>}
    </label>
  );
}

export const StatusSelect = ({ value = "active" }: { value?: string }) => (
  <Select label="Situação" name="status" defaultValue={value}
    options={[{ value: "active", label: "Ativa" }, { value: "inactive", label: "Inativa" }]} />
);
