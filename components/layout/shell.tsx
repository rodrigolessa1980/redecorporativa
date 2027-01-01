import { signOut } from "@/app/(auth)/actions";
import { requireMember } from "@/lib/auth/session";
import { MobileBar, Sidebar } from "./nav";

export async function Shell({ children }: { children: React.ReactNode }) {
  const me = await requireMember();
  const nav = { permissions: Object.keys(me.permissions), signOut };
  return (
    <div className="lg:flex">
      <Sidebar {...nav} />
      <MobileBar {...nav} />
      <main id="conteudo" className="min-w-0 flex-1 px-4 py-7 sm:px-8 lg:px-12 lg:py-10">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
