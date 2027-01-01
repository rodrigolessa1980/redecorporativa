"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

const OPTIONS = [
  { value: "light dark", label: "Automático", Icon: Monitor },
  { value: "light", label: "Claro", Icon: Sun },
  { value: "dark", label: "Escuro", Icon: Moon },
];
const meta = () => document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');

function subscribe(onChange: () => void) {
  const sync = (e: StorageEvent) => { if (e.key === "color-scheme") { apply(e.newValue); onChange(); } };
  const observer = new MutationObserver(onChange);
  const node = meta();
  if (node) observer.observe(node, { attributes: true });
  window.addEventListener("storage", sync);
  return () => { observer.disconnect(); window.removeEventListener("storage", sync); };
}
function apply(value: string | null) { meta()?.setAttribute("content", value ?? "light dark"); }

export function ThemeChoice() {
  const current = useSyncExternalStore(subscribe, () => meta()?.content ?? "light dark", () => "light dark");
  return (
    <fieldset>
      <legend className="sr-only">Aparência</legend>
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-sunken p-1 sm:max-w-md">
        {OPTIONS.map(({ value, label, Icon }) => (
          <label key={value} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold text-soft has-checked:bg-surface has-checked:text-ink has-checked:shadow-card has-focus-visible:outline-3 has-focus-visible:outline-accent">
            <input type="radio" name="theme" value={value} checked={current === value} className="sr-only"
              onChange={() => {
                apply(value);
                try {
                  if (value === "light dark") localStorage.removeItem("color-scheme");
                  else localStorage.setItem("color-scheme", value);
                } catch { /* Sem armazenamento, a escolha vale só nesta página. */ }
              }} />
            <Icon className="size-4" aria-hidden="true" /> {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
