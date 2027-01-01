// Sobe o Supabase local só com os serviços que a aplicação usa.
// O Auth busca os modelos de e-mail no gateway ao iniciar. Numa partida a frio ele chega antes do gateway
// e envia o modelo padrão, sem o código. Reiniciar o Auth com o gateway já no ar resolve isso.
import { execSync } from "node:child_process";

const run = (command) => execSync(command, { stdio: "inherit" });
run("npx supabase start -x studio,logflare,vector,imgproxy,edge-runtime,realtime,storage-api,postgres-meta,supavisor");
run("docker restart supabase_auth_redecorporativa");

for (let i = 0; ; i++) {
  const ok = await fetch("http://127.0.0.1:54321/auth/v1/health").then((r) => r.status < 500, () => false);
  if (ok) break;
  if (i === 60) throw new Error("O Auth local não respondeu em 30 segundos.");
  await new Promise((r) => setTimeout(r, 500));
}
console.log("Supabase local pronto.");
