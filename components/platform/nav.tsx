"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/plataforma", label: "Clientes", also: "/plataforma/clientes" },
  { href: "/plataforma/equipe", label: "Equipe" },
  { href: "/plataforma/termos", label: "Termos padrão" },
];

export function PlatformTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Plataforma" className="max-sm:order-last max-sm:basis-full">
      <ul className="flex gap-1">
        {TABS.map(({ href, label, also }) => (
          <li key={href}>
            <Link href={href} aria-current={path === href || (also && path.startsWith(also)) ? "page" : undefined}
              className="grid min-h-11 place-items-center rounded-full px-4 font-medium text-on-deep outline-offset-0 hover:text-white focus-visible:outline-white aria-[current=page]:bg-white/12 aria-[current=page]:font-semibold aria-[current=page]:text-white">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
