"use client";

import { Check, CircleHelp, LoaderCircle, X } from "lucide-react";
import { useState, useTransition } from "react";
import { rsvpEvent } from "@/app/(social)/actions";
import { Notice } from "@/components/ui/form";
import type { Attendance, EventDetail } from "@/lib/social/types";

type Choice = Exclude<Attendance, "waitlist">;

export function Answer({ e }: { e: Pick<EventDetail, "id" | "mine" | "position" | "promoted" | "changed" | "capacity" | "going" | "waitlist"> }) {
  const [chosen, setChosen] = useState<Choice>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const full = e.capacity !== null && e.going >= e.capacity && e.mine !== "going";
  const current: Choice | undefined = e.mine === "waitlist" ? "going" : e.mine ?? undefined;
  const options = [
    { value: "going", label: full ? "Entrar na fila" : "Vou", Icon: Check }, { value: "maybe", label: "Talvez", Icon: CircleHelp }, { value: "declined", label: "Não vou", Icon: X },
  ] as const;
  const message = e.mine === "waitlist" ? `Você está em ${e.position}º lugar na lista de espera. Se abrir uma vaga na sua vez, sua presença é confirmada sozinha.`
    : e.mine === "going" ? (e.promoted ? "Abriu uma vaga e sua presença foi confirmada." : "Sua presença está confirmada.")
      : e.mine === "maybe" ? "Anotado. Um talvez não reserva vaga." : e.mine === "declined" ? "Tudo bem. Ninguém vê essa resposta." : full ? "As vagas acabaram, mas ainda dá para entrar na lista de espera." : "Responda se quiser. Participar é sempre opcional.";
  return (
    <div className="grid gap-3">
      {e.changed && <p className="rounded-2xl bg-amber-soft px-4 py-3 text-sm leading-relaxed text-amber">O horário ou o local mudou depois da sua resposta. Confira os dados e responda de novo.</p>}
      <div role="group" aria-label="Sua resposta" className="grid grid-cols-3 gap-1 rounded-2xl bg-sunken p-1">
        {options.map(({ value, label, Icon }) => {
          const on = (pending ? chosen : current) === value;
          return (
            <button key={value} type="button" aria-pressed={current === value} disabled={pending}
              onClick={() => { setChosen(value); setError(undefined); start(async () => setError((await rsvpEvent(e.id, value).catch(() => ({ error: "Sem conexão. Tente de novo." }))).error)); }}
              className={`grid min-h-16 place-content-center justify-items-center gap-1 rounded-xl px-1 text-sm leading-tight font-semibold transition-colors ${on ? "bg-action text-on-action" : "text-ink hover:bg-surface"}`}>
              {pending && chosen === value ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : <Icon className="size-5" aria-hidden="true" />}{value === "going" && e.mine === "waitlist" ? "Na fila" : label}
            </button>
          );
        })}
      </div>
      <p role="status" className="text-sm leading-relaxed text-soft">{message}</p>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
