const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Só assuntos que pedem canal reservado. "Denúncia" e "salário" aparecem em dúvidas legítimas, por isso o aviso pede confirmação e não bloqueia.
const TOPICS = /\b(assedi\w*|salari\w*|holerites?|contracheques?|denunci\w*|advertencias?|suspensao disciplinar|justa causa|demiss\w*|demitid\w*|discrimina(cao|d[oa]s?)|humilh\w*|ameac\w*|sigilos[oa]s?|confidencia\w*|atestados?)\b/;

/** O texto parece tratar de um assunto que não deve ser exposto a colegas? */
export const looksSensitive = (...parts: string[]) => TOPICS.test(fold(parts.join(" ")));
