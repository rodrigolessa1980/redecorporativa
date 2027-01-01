import { ArrowRight, Building2, MapPin, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FlowArt } from "@/components/brand/flow-art";
import { buttonClass } from "@/components/ui/button";
import { Avatar } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Início" };

type Company = { id: string; name: string; branches: { id: string; name: string; city: string | null; state: string | null }[] };

export default async function Page() {
  const me = await requireMember();
  const supabase = await createClient();
  const { data: companies } = await supabase.from("companies")
    .select("id, name, branches(id, name, city, state)")
    .eq("status", "active").eq("branches.status", "active").order("name").returns<Company[]>();
  const first = (me.nickname || me.display_name).split(" ")[0];
  const admin = Object.keys(me.permissions).length > 0;
  const facts = [
    ["Empresa", me.company], ["Filial", me.branch], ["Departamento", me.department], ["Cargo", me.job_title], ["Matrícula", me.registration_number],
  ].filter((f): f is [string, string] => Boolean(f[1]));

  return (
    <>
      <section className="relative isolate overflow-hidden rounded-card bg-[#06303a] px-6 py-10 text-white sm:px-10 sm:py-14">
        <FlowArt className="absolute inset-y-0 right-0 -z-10 h-full w-full opacity-20 sm:w-1/2 sm:opacity-90 sm:[mask-image:linear-gradient(to_right,transparent,black_35%)]" />
        <div className="sm:max-w-[48%]">
          <h1 className="text-4xl font-bold sm:text-5xl">Olá, {first}</h1>
          <p className="mt-3 text-lg text-[#d3ebe7]">Seu acesso ao {me.organization} está pronto. Este é o começo de um lugar para conhecer quem trabalha com você.</p>
          {!me.bio && <Link href="/configuracoes/perfil" className={`${buttonClass("light")} mt-7`}>Contar um pouco sobre mim</Link>}
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.25fr]">
        <section className="card p-6 sm:p-7" aria-labelledby="voce">
          <div className="flex items-center gap-4">
            <Avatar name={me.display_name} className="size-16 text-xl" />
            <div className="min-w-0">
              <h2 id="voce" className="text-xl font-bold">{me.display_name}</h2>
              <p className="text-sm break-all text-soft">{me.email}</p>
            </div>
          </div>
          {me.bio && <p className="mt-5">{me.bio}</p>}
          <dl className="mt-5 grid gap-3 border-t border-line pt-5">
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4"><dt className="text-soft">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-5 text-sm text-soft">Algo errado aqui? Esses dados são mantidos pelo RH.</p>
        </section>

        <section className="card p-6 sm:p-7" aria-labelledby="grupo">
          <h2 id="grupo" className="text-xl font-bold">Empresas do {me.organization}</h2>
          <ul className="mt-4 divide-y divide-line">
            {(companies ?? []).map((c) => (
              <li key={c.id} className="flex items-start gap-4 py-4 last:pb-0">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sunken text-green"><Building2 className="size-5" aria-hidden="true" /></span>
                <div>
                  <p className="font-semibold">{c.name}{c.name === me.company && <span className="ml-2 text-sm font-normal text-soft">sua empresa</span>}</p>
                  {c.branches.map((b) => (
                    <p key={b.id} className="mt-1 flex items-center gap-1.5 text-sm text-soft">
                      <MapPin className="size-3.5" aria-hidden="true" />{[b.name, b.city && `${b.city}${b.state ? `, ${b.state}` : ""}`].filter(Boolean).join(" em ")}
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {admin && me.aal === "aal1" && (
        <section className="card mt-6 flex flex-wrap items-center gap-5 p-6 sm:p-7">
          <ShieldCheck className="size-8 text-green" aria-hidden="true" />
          <div className="flex-1 basis-72">
            <h2 className="text-lg font-bold">Confirme a segunda etapa para administrar</h2>
            <p className="mt-1 text-soft">Você pode consultar a administração, mas mudanças pedem um código do seu aplicativo autenticador.</p>
          </div>
          <Link href="/configuracoes/seguranca" className={buttonClass()}>Confirmar agora <ArrowRight className="size-4" aria-hidden="true" /></Link>
        </section>
      )}
    </>
  );
}
