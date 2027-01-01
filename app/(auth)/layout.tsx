import { FlowArt } from "@/components/brand/flow-art";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh max-lg:grid-rows-[auto_1fr] lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative isolate flex flex-col justify-between overflow-hidden bg-[#06303a] p-6 text-white max-lg:h-44 lg:sticky lg:top-0 lg:h-dvh lg:p-12">
        <FlowArt className="absolute inset-x-0 top-0 -z-10 h-full w-full max-lg:opacity-45 lg:h-[66%]" />
        <Logo inverted />
        <div className="max-w-md max-lg:hidden">
          <p className="font-display text-5xl leading-[1.05] font-bold tracking-tight">Gente que trabalha junto, mas ainda não se conhecia.</p>
          <p className="mt-5 text-lg text-[#c5e4e0]">Conectar pessoas. Compartilhar conhecimento. Valorizar conquistas.</p>
        </div>
      </aside>
      <main id="conteudo" className="grid items-center px-6 py-10 sm:px-12 max-lg:items-start">
        <div className="mx-auto w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
