import "@fontsource-variable/onest";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";
import type { Metadata } from "next";
import { headers } from "next/headers";

export const metadata: Metadata = {
  title: { default: "FLOW Connect", template: "%s · FLOW Connect" },
  description: "Conectar pessoas. Compartilhar conhecimento. Valorizar conquistas.",
  robots: { index: false, follow: false },
};

// Aplica a aparência escolhida antes da primeira pintura, para a tela não piscar.
const THEME = `try{const v=localStorage.getItem("color-scheme");if(v)document.querySelector('meta[name="color-scheme"]').content=v}catch{}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" suppressHydrationWarning />
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body>
        <a href="#conteudo" className="sr-only z-50 rounded-full bg-action px-5 py-3 font-semibold text-on-action focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Ir para o conteúdo
        </a>
        {children}
      </body>
    </html>
  );
}
