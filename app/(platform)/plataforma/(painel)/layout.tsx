import { LogOut } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/logo";
import { PlatformTabs } from "@/components/platform/nav";
import { requirePlatform } from "@/lib/auth/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const access = await requirePlatform();
  const action = "flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-medium text-on-deep hover:text-white focus-visible:outline-white";
  return (
    <>
      <header className="bg-deep">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-8">
          <Link href="/plataforma" aria-label="FLOW Connect, clientes" className="focus-visible:outline-white"><Logo inverted /></Link>
          <PlatformTabs />
          <div className="ml-auto flex items-center">
            {(access.state === "active" || access.state === "terms") && <Link href="/inicio" className={action}>Minha rede</Link>}
            <form action={signOut}><button className={action}><LogOut className="size-4" aria-hidden="true" />Sair</button></form>
          </div>
        </div>
      </header>
      <main id="conteudo" className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">{children}</main>
    </>
  );
}
