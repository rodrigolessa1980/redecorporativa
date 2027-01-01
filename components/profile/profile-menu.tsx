"use client";

import { Ban, Ellipsis, Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { blockUser } from "@/app/(social)/actions";
import { Confirm } from "@/components/feed/post-card";
import { ReportModal } from "@/components/feed/report-form";
import { Modal } from "@/components/ui/modal";

export function ProfileMenu({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [panel, setPanel] = useState<"block" | "report" | null>(null);
  const row = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-sunken";
  return (
    <>
      <button type="button" popoverTarget="opcoes-perfil" aria-label="Mais opções" className="grid size-12 place-items-center rounded-full border border-line bg-surface hover:bg-sunken"><Ellipsis className="size-5" aria-hidden="true" /></button>
      <div id="opcoes-perfil" popover="auto" className="pop w-56" onClick={(e) => e.currentTarget.hidePopover()}>
        <button type="button" className={row} onClick={() => setPanel("block")}><Ban className="size-4.5 text-soft" aria-hidden="true" />Bloquear</button>
        <button type="button" className={row} onClick={() => setPanel("report")}><Flag className="size-4.5 text-soft" aria-hidden="true" />Denunciar perfil</button>
      </div>
      <Modal open={panel === "block"} onClose={() => setPanel(null)} title={`Bloquear ${name}?`}
        description="Vocês deixam de ver o perfil, as publicações e os comentários um do outro. A pessoa não é avisada. Você pode desfazer em Privacidade.">
        <Confirm label="Bloquear" run={async () => {
          const r = await blockUser(id, true).catch(() => ({ error: "Sem conexão. Tente de novo." }));
          if (r.error) return r.error;
          router.push("/configuracoes/privacidade");
        }} />
      </Modal>
      <ReportModal type="profile" id={id} open={panel === "report"} onClose={() => setPanel(null)} />
    </>
  );
}

export function Unblock({ id, name }: { id: string; name: string }) {
  return <Confirm label={`Desbloquear ${name}`} run={async () => (await blockUser(id, false).catch(() => ({ error: "Sem conexão. Tente de novo." }))).error} />;
}
