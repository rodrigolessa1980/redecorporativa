"use client";

import { reportContent } from "@/app/(social)/actions";
import { Modal } from "@/components/ui/modal";
import { ActionForm, Select, Submit, TextArea } from "@/components/ui/form";
import { REASONS } from "@/lib/social/labels";
import type { ReportTarget } from "@/lib/social/types";

export function ReportModal({ type, id, open, onClose }: { type: ReportTarget; id: string; open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Denunciar" description="Sua identidade fica restrita a quem faz a moderação. A pessoa denunciada não é avisada de quem denunciou.">
      <ActionForm action={reportContent}>
        <input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} />
        <Select label="O que aconteceu" name="reason" options={REASONS} />
        <TextArea label="Detalhes" name="details" optional maxLength={500} hint="Casos de assédio, saúde ou conflito individual pedem também o canal reservado da sua empresa." />
        <Submit className="justify-self-start">Enviar denúncia</Submit>
      </ActionForm>
    </Modal>
  );
}
