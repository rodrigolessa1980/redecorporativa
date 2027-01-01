import { signOut } from "@/app/(auth)/actions";
import { requireMember } from "@/lib/auth/session";
import { MobileBar, Sidebar, TabBar } from "./nav";

export async function Shell({ children }: { children: React.ReactNode }) {
  const me = await requireMember();
  const nav = { me: me.user_id, permissions: Object.keys(me.permissions), signOut };
  return (
    <div className="lg:flex">
      <Sidebar {...nav} />
      <MobileBar {...nav} />
      <main id="conteudo" className="min-w-0 flex-1 px-4 pt-6 pb-28 sm:px-8 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
      <TabBar me={me.user_id} />
    </div>
  );
}
