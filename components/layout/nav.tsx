"use client";

import {
  Building2, FileText, Gauge, Globe2, History, House, Landmark, LayoutGrid, LogOut, MapPin, Menu, Network, ShieldCheck,
  UserCheck, UserRound, Users, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Logo } from "@/components/brand/logo";
import type { PermissionKey } from "@/lib/auth/session";

type Item = { href: string; label: string; Icon: typeof House; needs?: PermissionKey[] };

const MAIN: Item[] = [
  { href: "/inicio", label: "Início", Icon: House },
  { href: "/configuracoes/perfil", label: "Meu perfil", Icon: UserRound },
  { href: "/configuracoes/seguranca", label: "Segurança", Icon: ShieldCheck },
];
const ADMIN: Item[] = [
  { href: "/admin", label: "Visão geral", Icon: Gauge, needs: ["metrics.read"] },
  { href: "/admin/colaboradores", label: "Colaboradores", Icon: Users, needs: ["members.read"] },
  { href: "/admin/usuarios", label: "Contas", Icon: UserCheck, needs: ["members.read"] },
  { href: "/admin/permissoes", label: "Papéis e permissões", Icon: Network, needs: ["roles.assign", "roles.manage"] },
  { href: "/admin/organizacoes", label: "Organização", Icon: Landmark, needs: ["org.manage"] },
  { href: "/admin/empresas", label: "Empresas", Icon: Building2, needs: ["structure.manage"] },
  { href: "/admin/filiais", label: "Filiais", Icon: MapPin, needs: ["structure.manage"] },
  { href: "/admin/departamentos", label: "Departamentos", Icon: LayoutGrid, needs: ["structure.manage"] },
  { href: "/admin/dominios", label: "Domínios", Icon: Globe2, needs: ["domains.manage"] },
  { href: "/admin/termos", label: "Termos", Icon: FileText, needs: ["terms.manage"] },
  { href: "/admin/auditoria", label: "Auditoria", Icon: History, needs: ["audit.read"] },
];

type Props = { permissions: string[]; signOut: () => Promise<void> };

function Links({ permissions, signOut }: Props) {
  const path = usePathname();
  const admin = ADMIN.filter((i) => i.needs?.some((p) => permissions.includes(p)));
  const link = ({ href, label, Icon }: Item) => (
    <li key={href}>
      <Link href={href} aria-current={path === href ? "page" : undefined}
        className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium text-soft hover:bg-sunken hover:text-ink aria-[current=page]:bg-mint aria-[current=page]:font-semibold aria-[current=page]:text-ink">
        <Icon className="size-5 shrink-0" aria-hidden="true" />{label}
      </Link>
    </li>
  );
  return (
    <>
      <ul className="grid gap-0.5">{MAIN.map(link)}</ul>
      {admin.length > 0 && (
        <>
          <p className="mt-6 mb-2 px-3 text-sm font-semibold text-soft">Administração</p>
          <ul className="grid gap-0.5">{admin.map(link)}</ul>
        </>
      )}
      <form action={signOut} className="mt-auto pt-6">
        <button className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 font-medium text-soft hover:bg-sunken hover:text-ink">
          <LogOut className="size-5" aria-hidden="true" />Sair
        </button>
      </form>
    </>
  );
}

export function Sidebar(props: Props) {
  return (
    <nav aria-label="Principal" className="sticky top-0 flex h-dvh w-68 shrink-0 flex-col overflow-y-auto border-r border-line bg-surface px-4 py-6 max-lg:hidden">
      <Link href="/inicio" className="mb-8 px-2" aria-label="FLOW Connect, início"><Logo /></Link>
      <Links {...props} />
    </nav>
  );
}

export function MobileBar(props: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  useEffect(() => { ref.current?.close(); }, [path]);
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface/90 px-4 py-3 backdrop-blur lg:hidden">
      <Link href="/inicio" aria-label="FLOW Connect, início"><Logo /></Link>
      <button type="button" aria-haspopup="dialog" aria-label="Abrir menu" onClick={() => ref.current?.showModal()}
        className="grid size-12 place-items-center rounded-full hover:bg-sunken"><Menu className="size-6" aria-hidden="true" /></button>
      <dialog ref={ref} aria-label="Menu" className="modal !mr-0 !h-dvh !max-h-none !w-80 max-w-[85vw] !rounded-r-none"
        onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
        <nav aria-label="Principal" className="flex min-h-full flex-col p-4">
          <button type="button" autoFocus aria-label="Fechar menu" onClick={() => ref.current?.close()}
            className="mb-2 grid size-12 place-items-center self-end rounded-full hover:bg-sunken"><X className="size-6" aria-hidden="true" /></button>
          <Links {...props} />
        </nav>
      </dialog>
    </header>
  );
}
