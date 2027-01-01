import type { AuthError, PostgrestError } from "@supabase/supabase-js";

const MESSAGES: Record<string, string> = {
  DOMAIN_NOT_ALLOWED: "Este e-mail não pertence a um domínio autorizado. Use seu e-mail corporativo.",
  NOT_AUTHENTICATED: "Sua sessão terminou. Entre novamente.",
  FORBIDDEN: "Você não tem permissão para fazer isso.",
  MFA_REQUIRED: "Confirme a verificação em duas etapas em Configurações > Segurança antes de alterar dados administrativos.",
  NOT_FOUND: "Não encontramos esse registro. Atualize a página e tente de novo.",
  INVALID_INPUT: "Confira os dados preenchidos.",
  INVALID_STATE: "A situação mudou desde que você abriu a página. Atualize e tente de novo.",
  TERMS_CHANGED: "Os termos foram atualizados agora há pouco. Leia a nova versão para continuar.",
  LAST_ADMIN: "Essa mudança deixaria a organização sem administrador. Dê o papel a outra pessoa antes.",
  SELF_CHANGE: "Você não pode alterar o seu próprio acesso. Peça a outro administrador.",
  REASON_REQUIRED: "Explique o motivo com pelo menos 5 caracteres.",
  INVALID_DOMAIN: "Digite um domínio válido, como empresa.com.br.",
  PUBLIC_DOMAIN: "Esse provedor é aberto a qualquer pessoa e não pode ser autorizado.",
  DOMAIN_UNAVAILABLE: "Esse domínio não está disponível.",
  EMAIL_LINKED: "O e-mail não pode mudar porque já existe uma conta ligada a ele.",
  ROSTER_EXISTS: "Esse e-mail já está na lista de colaboradores. Reative o vínculo por lá.",
  DUPLICATE: "Já existe um registro com esses dados.",
  TOO_MANY: "Foram muitas ações em pouco tempo. Espere um pouco e tente de novo.",
  LAST_COMMUNITY_ADMIN: "A comunidade ficaria sem responsável. Indique outra pessoa ou arquive a comunidade antes.",
  AUDIENCE_WIDENED: "Já há publicações feitas só para os participantes. Para não expor ninguém, o conteúdo continua fechado.",
  EVENT_CLOSED: "Este evento já começou, terminou ou foi cancelado.",
  EVENT_PAST: "Escolha uma data e um horário que ainda não passaram.",
  AUDIENCE_LOCKED: "Já há respostas ou comentários. Para não expor nem excluir ninguém, o público do evento não muda mais.",
  CAPACITY_BELOW: "Já há mais pessoas confirmadas do que esse limite.",
  QUESTION_AUDIENCE: "Já há respostas de colegas. Para não expor o que escreveram, o público da dúvida não muda mais.",
  QUESTION_ANSWERED: "Colegas já contribuíram com esta dúvida. Arquive em vez de excluir.",
  ASSIGNEE_OUTSIDE: "Essa pessoa não faz parte do público da dúvida. Escolha outra ou ajuste quem pode ver.",
  ANSWER_LOCKED: "Esta resposta foi aceita como solução. Para mudar, é preciso reabrir a dúvida.",
  ARTICLE_REMOVED: "A moderação retirou o artigo feito com esta resposta. Ele não pode voltar à base.",
  SOURCE_OPEN: "A dúvida de origem está aberta. Aceite uma solução nela para o artigo voltar a valer.",
  REVIEW_PAST: "A próxima revisão precisa ser em uma data futura.",
  BRANCH_NOT_FOUND: "a filial não existe nessa empresa",
  DEPARTMENT_NOT_FOUND: "o departamento não existe nessa empresa ou filial",
};

const IMPORT_MESSAGES: Record<string, string> = {
  ...MESSAGES,
  DUPLICATE: "a matrícula ou o e-mail já pertence a outra pessoa",
  INVALID_INPUT: "há um campo inválido ou vazio",
  DOMAIN_NOT_ALLOWED: "o e-mail não usa um domínio autorizado",
  EMAIL_LINKED: "o e-mail já está ligado a uma conta",
  FORBIDDEN: "você não pode alterar essa pessoa",
};

export function messageFor(code: string): string | undefined {
  return MESSAGES[code];
}

/** Traduz um erro do banco sem expor detalhe técnico. O código interno vai para o log com um identificador. */
export function rpcMessage(error: PostgrestError): string {
  if (error.message === "IMPORT_ROW") {
    try {
      const { line, code } = JSON.parse(error.details ?? "{}");
      return `Nada foi importado. Linha ${line + 1} do arquivo: ${IMPORT_MESSAGES[code] ?? "há um campo inválido"}.`;
    } catch {
      return "Nada foi importado. Confira o arquivo.";
    }
  }
  if (error.code === "P0001" && MESSAGES[error.message]) return MESSAGES[error.message];
  if (error.code === "23505") return MESSAGES.DUPLICATE;
  if (["23503", "23514", "22P02", "22007", "22008"].includes(error.code)) return MESSAGES.INVALID_INPUT;
  return unexpected("rpc", error.code);
}

export function authMessage(error: AuthError): string {
  if (error.message.includes("DOMAIN_NOT_ALLOWED")) return MESSAGES.DOMAIN_NOT_ALLOWED;
  if (error.code === "otp_expired" || error.code === "mfa_verification_failed") return "Código incorreto ou vencido. Confira e tente de novo.";
  if (error.code === "over_email_send_rate_limit" || error.status === 429) return "Muitas tentativas seguidas. Aguarde um minuto e tente de novo.";
  return unexpected("auth", error.code ?? String(error.status));
}

function unexpected(source: string, code: string): string {
  const requestId = crypto.randomUUID().slice(0, 8);
  console.error(JSON.stringify({ level: "error", source, code, requestId }));
  return `Não conseguimos concluir agora. Tente de novo em instantes. Código de suporte: ${requestId}.`;
}
