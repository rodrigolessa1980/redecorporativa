"use client";

import {
  Bookmark, BriefcaseBusiness, Building2, FileText, Flag, Gauge, Globe2, History, House, Landmark, LayoutGrid, LogOut, Lock, MapPin, Menu, Network, Plus, Settings2, ShieldCheck,
  UserCheck, UserRound, Users, UsersRound, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Logo } from "@/components/brand/logo";
import type { PermissionKey } from "@/lib/auth/session";

type Item = { href: string; label: string; Icon: typeof House; needs?: PermissionKey[] };

const main = (me: string): Item[] => [
  { href: "/inicio", label: "Início", Icon: House },
  { href: `/perfil/${me}`, label: "Meu perfil", Icon: UserRound },
  { href: "/pessoas", label: "Encontrar pessoas", Icon: Users },
  { href: "/comunidades", label: "Comunidades", Icon: UsersRound },
  { href: "/salvos", label: "Salvos", Icon: Bookmark },
];
const SETTINGS: Item[] = [
  { href: "/configuracoes/perfil", label: "Editar perfil", Icon: Settings2 },
  { href: "/configuracoes/privacidade", label: "Privacidade", Icon: Lock },
  { href: "/configuracoes/seguranca", label: "Segurança", Icon: ShieldCheck },
];
const ADMIN: Item[] = [
  { href: "/admin", label: "Visão geral", Icon: Gauge, needs: ["metrics.read"] },
  { href: "/admin/colaboradores", label: "Colaboradores", Icon: Users, needs: ["members.read"] },
  { href: "/admin/usuarios", label: "Contas", Icon: UserCheck, needs: ["members.read"] },
  { href: "/admin/denuncias", label: "Denúncias", Icon: Flag, needs: ["content.moderate"] },
  { href: "/admin/permissoes", label: "Papéis e permissões", Icon: Network, needs: ["roles.assign", "roles.manage"] },
  { href: "/admin/organizacoes", label: "Organização", Icon: Landmark, needs: ["org.manage"] },
  { href: "/admin/empresas", label: "Empresas", Icon: Building2, needs: ["structure.manage"] },
  { href: "/admin/filiais", label: "Filiais", Icon: MapPin, needs: ["structure.manage"] },
  { href: "/admin/departamentos", label: "Departamentos", Icon: LayoutGrid, needs: ["structure.manage"] },
  { href: "/admin/dominios", label: "Domínios", Icon: Globe2, needs: ["domains.manage"] },
  { href: "/admin/termos", label: "Termos", Icon: FileText, needs: ["terms.manage"] },
  { href: "/admin/auditoria", label: "Auditoria", Icon: History, needs: ["audit.read"] },
];

type Props = { me: string; platform?: boolean; permissions: string[]; signOut: () => Promise<void> };

function Links({ me, platform, permissions, signOut }: Props) {
  const path = usePathname();
  const admin = ADMIN.filter((i) => i.needs?.some((p) => permissions.includes(p)));
  const link = ({ href, label, Icon }: Item) => (
    <li key={href}>
      <Link href={href} aria-current={path === href ? "page" : undefined}
        className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium text-soft hover:bg-sunken hover:text-ink aria-[current=page]:bg-tint aria-[current=page]:font-semibold aria-[current=page]:text-ink">
        <Icon className="size-5 shrink-0" aria-hidden="true" />{label}
      </Link>
    </li>
  );
  const heading = "mt-6 mb-2 px-3 text-sm font-semibold text-soft";
  return (
    <>
      <ul className="grid gap-0.5">{main(me).map(link)}</ul>
      <p className={heading}>Configurações</p>
      <ul className="grid gap-0.5">{SETTINGS.map(link)}</ul>
      {admin.length > 0 && (
        <>
          <p className={heading}>Administração</p>
          <ul className="grid gap-0.5">{admin.map(link)}</ul>
        </>
      )}
      {platform && (
        <>
          <p className={heading}>Plataforma</p>
          <ul className="grid gap-0.5">{link({ href: "/plataforma", label: "Clientes", Icon: BriefcaseBusiness })}</ul>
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

/** Os cinco destinos principais ao alcance do polegar. O restante fica no menu do topo. */
export function TabBar({ me }: { me: string }) {
  const path = usePathname();
  const tabs = [
    { href: "/inicio", label: "Início", Icon: House }, { href: "/pessoas", label: "Pessoas", Icon: Users }, { href: "/publicar", label: "Publicar", Icon: Plus },
    { href: "/comunidades", label: "Comunidades", Icon: UsersRound }, { href: `/perfil/${me}`, label: "Perfil", Icon: UserRound },
  ];
  return (
    <nav aria-label="Atalhos" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {tabs.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link href={href} aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}
              className="group flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-semibold text-soft aria-[current=page]:text-accent">
              {href === "/publicar" ? <span className="grid size-8 place-items-center rounded-full bg-action text-on-action"><Icon className="size-5" aria-hidden="true" /></span> : <Icon className="size-6" aria-hidden="true" />}
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
