import { Search } from "lucide-react";
import type { Metadata } from "next";
import { FlowArt } from "@/components/brand/flow-art";
import { Home } from "@/components/feed/home";
import { buttonClass } from "@/components/ui/button";
import { requireMember } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Início" };

export default async function Page() {
  const me = await requireMember();
  const first = (me.nickname || me.display_name).split(" ")[0];
  return (
    <Home path="/inicio">
      <section className="relative isolate mb-5 overflow-hidden rounded-card bg-deep px-5 ring-1 ring-line py-7 text-white sm:px-8 sm:py-9">
        <FlowArt className="absolute inset-y-0 right-0 -z-10 h-full w-full opacity-15 sm:w-3/5 sm:opacity-80 sm:[mask-image:linear-gradient(to_right,transparent,black_60%)]" />
        <h1 className="text-3xl font-bold sm:text-4xl">Olá, {first}</h1>
        <p className="mt-1.5 max-w-sm text-on-deep">Encontre quem sabe, quem gosta e quem pode ajudar no {me.organization}.</p>
        <form action="/pessoas" role="search" className="mt-5 flex max-w-lg gap-2 rounded-full bg-white p-1.5 shadow-card">
          <label htmlFor="busca" className="sr-only">Buscar pessoas, habilidades e interesses</label>
          <Search className="ml-3 size-5 shrink-0 self-center text-[#4c5b78]" aria-hidden="true" />
          <input id="busca" name="q" type="search" placeholder="Quem sabe Power BI?" className="min-w-0 flex-1 rounded-full bg-transparent px-1 text-[#0a1630] outline-offset-0 placeholder:text-[#4c5b78]" />
          <button className={`${buttonClass("light", "sm")} !bg-deep !text-white`}>Buscar</button>
        </form>
      </section>
    </Home>
  );
}
