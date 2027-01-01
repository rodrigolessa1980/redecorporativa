import Link from "next/link";
import { Mark } from "@/components/brand/logo";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="conteudo" className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
      <Mark className="size-14" />
      <h1 className="text-3xl font-bold">Essa página não existe</h1>
      <p className="max-w-sm text-soft">O endereço pode ter mudado ou ainda não fazer parte do FLOW Connect.</p>
      <Link href="/" className={buttonClass()}>Voltar ao início</Link>
    </main>
  );
}
