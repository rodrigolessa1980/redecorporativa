// Preenche o Supabase LOCAL com pessoas, comunidades, publicações e eventos fictícios. APAGA os dados que houver nele.
// Uso: npm run db:demo. Tudo passa pelas mesmas funções que a aplicação usa, com a sessão de cada pessoa.
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { activate, id, resetData, sql, withMfa } from "../tests/helpers/local.ts";

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
await resetData();
await sql(`insert into public.employee_roster (org_id, company_id, branch_id, department_id, work_email, full_name, job_title, hired_on)
  select r.org_id, r.company_id, r.branch_id, r.department_id, v.email, v.name, v.job, v.hired::date
  from (values ('rafael.kim@nativa.example', 'iara.campos@nativa.example', 'Iara Campos', 'Designer de Produto', '2022-09-12'),
               ('bruno.sales@aurora.example', 'dora.viana@aurora.example', 'Dora Viana', 'Técnica de Manutenção', '2016-04-04')) as v(ref, email, name, job, hired)
  join public.employee_roster r on r.work_email = v.ref`);
const org = await id("public.organizations", "slug", "grupo-aurora");

const PEOPLE = {
  helena: ["helena.prado@aurora.example", "Helena Prado", "Gosto de aproximar gente e de café coado.", ["Gestão de projetos", "Excel"], { hobby: ["Café", "Fotografia"], sport: ["Corrida"] }],
  marina: ["marina.lopes@aurora.example", "Marina Lopes", "Há anos ajudando pessoas a começarem bem por aqui.", ["Recrutamento", "Comunicação", "Excel"], { hobby: ["Culinária"], travel: ["Serra"] }],
  bruno: ["bruno.sales@aurora.example", "Bruno Sales", "Produção de segunda a sexta, churrasco no sábado.", ["Produção", "Segurança do trabalho"], { hobby: ["Churrasco", "Culinária"], sport: ["Futebol"] }],
  caio: ["caio.nunes@vertice.example", "Caio Nunes", "Conferente, corredor de rua e pai de dois vira-latas.", ["Logística", "Conferência de carga"], { sport: ["Corrida", "Ciclismo"], other: ["Cachorros"] }],
  livia: ["livia.ramos@vertice.example", "Lívia Ramos", "Estrada é comigo mesmo.", ["Logística", "Gestão de frota", "Excel"], { travel: ["Motociclismo"], sport: ["Corrida"] }],
  rafael: ["rafael.kim@nativa.example", "Rafael Kim", "Transformo planilha teimosa em painel.", ["Power BI", "SQL", "Excel"], { game: ["Xadrez"], sport: ["Corrida"] }],
  iara: ["iara.campos@nativa.example", "Iara Campos", "Desenho telas, plantas e, às vezes, as duas juntas.", ["Design", "Pesquisa com usuários"], { hobby: ["Fotografia", "Jardinagem"] }],
  dora: ["dora.viana@aurora.example", "Dora Viana", "Se faz barulho estranho, eu quero ver.", ["Manutenção", "Elétrica industrial"], { travel: ["Motociclismo"], hobby: ["Churrasco"] }],
};
const db = {}, uid = {};
for (const [k, [email, name, bio, skills, interests]] of Object.entries(PEOPLE)) {
  db[k] = await activate(email);
  ok(await db[k].rpc("save_my_profile", { p_display_name: name, p_nickname: null, p_bio: bio }));
  ok(await db[k].rpc("save_my_professional", { p_skills: skills, p_can_help: ["rafael", "dora", "livia"].includes(k), p_help_topics: k === "rafael" ? "Painéis no Power BI e fórmulas do Excel que não fecham." : null,
    p_items: k === "rafael" ? [{ kind: "certification", title: "Análise de dados", place: "Instituto Fictício", year: 2024 }, { kind: "project", title: "Painel de entregas da frota", place: "Nativa Tecnologia", year: 2025 }] : [], p_visibility: "organization" }));
  ok(await db[k].rpc("save_my_personal", { p_interests: interests, p_visibility: "organization" }));
  uid[k] = await id("public.users", "email", email);
}

// Ilustrações feitas aqui mesmo, para não usar foto de ninguém.
const sunrise = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="860"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#28427f"/><stop offset=".55" stop-color="#f08a6c"/><stop offset="1" stop-color="#ffd9a0"/></linearGradient></defs><rect width="1400" height="860" fill="url(#s)"/><circle cx="960" cy="470" r="92" fill="#fff1cf"/><path d="M0 560 220 400l190 130 230-190 260 210 200-120 300 170v300H0Z" fill="#5d5a93"/><path d="M0 660c240-90 420-60 640-10s470-80 760-30v240H0Z" fill="#2d3a6b"/><path d="M0 860c180-190 520-150 700-150s360 20 700 150Z" fill="#16214a"/><path d="M620 860c60-90 20-110 80-150h40c-20 50 60 80 110 150Z" fill="#f6c89a"/><g fill="#0b1230"><circle cx="652" cy="640" r="15"/><path d="m640 660 26-3 8 40 22 34-9 7-27-34-14 46-12-3 9-52Z"/><circle cx="742" cy="628" r="15"/><path d="m730 648 26-3 8 40 22 34-9 7-27-34-14 46-12-3 9-52Z"/></g></svg>`;
const plants = (bg, leaf, pot) => `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><rect width="900" height="900" fill="${bg}"/><rect y="690" width="900" height="210" fill="#fff" opacity=".35"/><path d="M340 560h220l-26 200H366Z" fill="${pot}"/><g fill="${leaf}"><path d="M450 560C430 380 330 300 220 290c20 150 110 240 230 270Z"/><path d="M450 560c0-180 90-300 220-330 0 170-70 290-220 330Z"/><path d="M450 560c-40-170-30-300 20-430 70 130 60 290-20 430Z" opacity=".8"/></g></svg>`;
async function photo(who, bucket, svg, size) {
  const { data, info } = await sharp(Buffer.from(svg)).resize(size).webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
  const path = `${org}/${uid[who]}/${randomUUID()}.webp`;
  ok(await db[who].storage.from(bucket).upload(path, data, { contentType: "image/webp" }));
  return { path, width: info.width, height: info.height };
}

const community = async (who, name, description, category, members, rules = null, only = false) => {
  const c = ok(await db[who].rpc("save_community", { p_id: null, p_name: name, p_description: description, p_rules: rules, p_category: category, p_members_only: only }));
  for (const m of members) ok(await db[m].rpc("join_community", { p_community: c }));
  return c;
};
const run = await community("caio", "Corrida de rua", "Treinos leves às quartas e longão no sábado. Todo ritmo é bem-vindo.", "sport", ["helena", "livia", "rafael"], "Ninguém fica para trás.\nAvise no grupo se for faltar.");
await community("bruno", "Churrasco de sexta", "Receitas, pontos da carne e o próximo encontro.", "food", ["dora", "marina"]);
const data = await community("rafael", "Excel e Power BI", "Dúvidas de planilha, painéis e atalhos que salvam a tarde.", "technology", ["livia", "helena", "marina"]);
await community("iara", "Fotografia", "Uma foto por semana, do jeito que der. Celular vale.", "arts", ["helena"]);
await community("livia", "Motociclistas do grupo", "Passeios curtos, roteiros e manutenção básica.", "travel", ["dora"], null, true);
ok(await db.caio.rpc("set_community_cover", { p_community: run, p_path: (await photo("caio", "communities", sunrise, { width: 1400, height: 490, position: "centre" })).path }));

const post = async (who, p_body, over = {}) => ok(await db[who].rpc("create_post", { p_request: randomUUID(), p_space: "personal", p_kind: "post", p_body, p_audience: "organization", ...over }));
const react = async (p, kinds) => { for (const [who, kind] of Object.entries(kinds)) ok(await db[who].rpc("react", { p_post: p, p_kind: kind })); };
const say = async (p, who, p_body, parent = null) => ok(await db[who].rpc("add_comment", { p_post: p, p_parent: parent, p_body })).id;

const a = await post("dora", "Troquei o rolamento da esteira 3 antes de quebrar. O sinal foi um chiado fino, só no começo do turno. Se ouvirem algo parecido, me chamem: dá para resolver em uma parada curta.", { p_space: "professional" });
await react(a, { bruno: "learned", livia: "learned", caio: "like" });
const b = await post("iara", "As mudas que levei para o escritório pegaram. Quem quiser uma, é só passar na minha mesa.", { p_media: [await photo("iara", "posts", plants("#dfeadf", "#2f6f4f", "#c9734b"), 900), await photo("iara", "posts", plants("#f2e3d5", "#3d7d5a", "#4a63a8"), 900)].map((m, i) => ({ ...m, alt: `Muda de planta em vaso ${i ? "azul" : "de barro"}` })) });
await react(b, { marina: "love", helena: "love" });
await say(b, "marina", "Quero uma! Passo aí amanhã.");
const c = await post("rafael", "Terminei hoje a certificação em análise de dados. Foram quatro meses estudando depois do jantar.", { p_space: "professional", p_kind: "achievement" });
await react(c, { helena: "celebrate", marina: "celebrate", livia: "celebrate", iara: "love" });
await say(c, "livia", "Parabéns! E obrigada pelo painel da frota, uso todo dia.");
const d = await post("livia", "Alguém tem um modelo de planilha para acompanhar a troca de pneus por veículo?", { p_space: "professional", p_community: data });
const q = await say(d, "rafael", "Tenho um quase pronto. Te mando hoje à tarde.");
await say(d, "livia", "Salvou meu mês!", q);
const e = await post("caio", "Primeiro longão do ano, seis da manhã. Éramos três na largada e sete na padaria. Sábado que vem tem mais, com percurso de 5 km para quem está começando.", { p_community: run, p_media: [{ ...(await photo("caio", "posts", sunrise, 1400)), alt: "Ilustração de duas pessoas correndo em uma estrada ao nascer do sol" }] });
await react(e, { helena: "love", livia: "celebrate", rafael: "like" });
await say(e, "helena", "Sábado eu vou. Devagar, mas vou.");
// Eventos, com datas contadas a partir de hoje.
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const nextWeekday = (week, from = 1) => { for (let n = from; ; n++) if (new Date(`${day(n)}T12:00:00Z`).getUTCDay() === week) return day(n); };
const event = async (who, over, answers = {}) => {
  const { id: e } = ok(await db[who].rpc("save_event", { p_id: null, p_request: randomUUID(), p_timezone: "America/Sao_Paulo", p_capacity: null, p_rules: null, p_audience: "organization",
    p_community: null, p_official: false, p_cover: null, p_publish: true, ...over }));
  for (const [p, status] of Object.entries(answers)) ok(await db[p].rpc("rsvp_event", { p_event: e, p_status: status }));
  return e;
};
const grill = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="800"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#1b1440"/><stop offset="1" stop-color="#b4462f"/></linearGradient></defs><rect width="1600" height="800" fill="url(#g)"/><g fill="#ffd27a"><circle cx="180" cy="150" r="11"/><circle cx="420" cy="215" r="11"/><circle cx="660" cy="240" r="11"/><circle cx="910" cy="235" r="11"/><circle cx="1160" cy="200" r="11"/><circle cx="1410" cy="130" r="11"/></g><path d="M0 90C500 300 1100 300 1600 60" fill="none" stroke="#ffd27a" stroke-opacity=".45" stroke-width="4"/><path d="M0 660h1600v140H0Z" fill="#120d2b"/><path d="M560 440h480c0 130-90 190-240 190S560 570 560 440Z" fill="#2a2150"/><path d="M540 425h520v22H540Z" fill="#8f86c9"/><path d="m690 620-60 150m280-150 60 150" stroke="#2a2150" stroke-width="18"/><g fill="#f08a3c"><path d="M660 420c-30-60 20-80 10-130 50 40 60 90 40 130Z"/><path d="M790 420c-40-80 30-110 15-180 70 60 80 130 50 180Z"/><path d="M930 420c-25-50 15-70 10-110 45 35 50 75 35 110Z"/></g></svg>`;
const weekend = nextWeekday(6, 2);
const runDay = await event("caio", { p_title: "Longão com café no fim", p_description: "Saímos juntos, cada um no seu ritmo, e terminamos na padaria. Tem percurso de 5 km para quem está começando e de 12 km para quem quer mais.\n\nLeve água e uma camiseta seca.", p_category: "sport",
  p_date: weekend, p_start: "06:30", p_end: "09:00", p_location: "Parque das Nascentes, portão 2", p_capacity: 5, p_rules: "Ninguém fica para trás.\nDesistiu? Mude sua resposta para liberar a vaga.", p_community: run,
  p_cover: (await photo("caio", "events", sunrise, { width: 1600, height: 800, position: "centre" })).path }, { livia: "going", rafael: "going", marina: "going", dora: "maybe", helena: "going", iara: "going" });
await db.caio.rpc("rsvp_event", { p_event: runDay, p_status: "going" });
const ask = ok(await db.iara.rpc("add_event_comment", { p_event: runDay, p_parent: null, p_body: "Nunca corri 5 km. Posso ir caminhando um pedaço?" })).id;
ok(await db.caio.rpc("add_event_comment", { p_event: runDay, p_parent: ask, p_body: "Pode e deve! Eu fecho o grupo e vou com você." }));
await event("bruno", { p_title: "Churrasco de boas-vindas", p_description: "Para quem chegou no último mês conhecer a turma. A carne é por nossa conta, a sobremesa é por sua.", p_category: "food",
  p_date: nextWeekday(5, 6), p_start: "19:00", p_end: "23:00", p_location: "Área de convivência da Matriz", p_cover: (await photo("bruno", "events", grill, { width: 1600, height: 800 })).path }, { dora: "going", marina: "going", helena: "maybe", caio: "going" });
await event("rafael", { p_title: "Power BI do zero em uma hora", p_description: "Traga uma planilha sua. A ideia é sair com o primeiro painel pronto.", p_category: "technology",
  p_date: nextWeekday(3, 4), p_start: "12:30", p_end: "13:30", p_location: "Sala Ipê e chamada de vídeo", p_community: data, p_capacity: 20 }, { livia: "going", helena: "going", marina: "going" });
await event("iara", { p_title: "Volta fotográfica no centro", p_description: "Duas horas andando devagar e olhando para cima. Celular vale.", p_category: "arts", p_date: nextWeekday(0, 12), p_start: "15:30", p_end: "17:30", p_location: "Em frente ao teatro antigo" }, { helena: "going" });
await event("livia", { p_title: "Passeio de moto até a serra", p_description: "Sessenta quilômetros de estrada boa, com parada para almoço.", p_category: "travel", p_date: nextWeekday(6, 20), p_start: "08:00", p_end: "16:00", p_location: "Posto da rodovia, km 12", p_capacity: 2 }, { dora: "going", bruno: "going" });
await withMfa(db.helena);
await event("helena", { p_title: "Encontro de líderes do grupo", p_description: "As prioridades do semestre, com tempo para perguntas de todas as empresas.", p_category: "career", p_date: nextWeekday(2, 9), p_start: "09:00", p_end: "11:30", p_location: "Auditório da Matriz", p_official: true }, { marina: "going", livia: "going", bruno: "maybe" });
const old = await event("marina", { p_title: "Café com quem chegou", p_description: "Uma roda de conversa com as pessoas novas do grupo.", p_category: "food", p_date: day(2), p_start: "15:00", p_end: "16:00", p_location: "Copa do segundo andar" }, { helena: "going", bruno: "going" });
await sql("update public.events set starts_at = starts_at - interval '14 days', ends_at = ends_at - interval '14 days' where id = $1", [old]);

// Dúvidas e base de conhecimento.
const inquire = async (who, p_title, p_problem, p_category, p_tags, over = {}) => ok(await db[who].rpc("create_question", { p_request: randomUUID(), p_title, p_problem, p_context: null, p_category, p_tags,
  p_audience: "organization", p_about_company: null, p_about_department: null, p_assignee: null, p_files: [], ...over }));
const respond = async (question, who, p_body, over = {}) => ok(await db[who].rpc("add_answer", { p_request: randomUUID(), p_question: question, p_parent: null, p_kind: "solution", p_body, p_files: [], ...over }));
const help = async (answer, ...who) => { for (const w of who) ok(await db[w].rpc("support_answer", { p_id: answer, p_support: true })); };
const settle = (question, who, answer) => db[who].rpc("accept_answer", { p_question: question, p_answer: answer, p_publish: true }).then(ok);
const sheet = async (who, name, lines) => {
  const path = `${org}/${uid[who]}/${randomUUID()}.csv`;
  ok(await db[who].storage.from("documents").upload(path, Buffer.from(lines.join("\n")), { contentType: "text/csv" }));
  return { path, name };
};
const q1 = await inquire("caio", "Como automatizar a conferência de duas planilhas?", "Toda segunda eu comparo a planilha de expedição com a de recebimento, linha por linha. São umas 800 linhas e sempre escapa alguma diferença de quantidade.", "systems", ["Excel", "Conferência de carga"],
  { p_context: "Tentei filtrar por código nas duas e olhar lado a lado, mas continua lento e cansativo.", p_assignee: uid.rafael, p_files: [await sheet("caio", "expedicao-exemplo.csv", ["codigo;quantidade", "A-102;40", "A-118;12"])] });
const a1 = await respond(q1, "rafael", "Dá para resolver com uma coluna a mais, sem macro:\n\n1. Coloque as duas planilhas no mesmo arquivo, uma em cada aba.\n2. Na aba de expedição, use PROCX para buscar a quantidade recebida pelo código.\n3. Na coluna ao lado, subtraia uma quantidade da outra.\n4. Filtre o que for diferente de zero. Só essas linhas precisam de conferência.\n\nDeixei um modelo pronto no anexo.",
  { p_files: [await sheet("rafael", "modelo-de-conferencia.csv", ["codigo;expedido;recebido;diferenca", "A-102;40;38;2"])] });
await respond(q1, "livia", "Se o código tiver espaço no fim, a busca falha. Use ARRUMAR antes.", { p_parent: a1 });
const a1b = await respond(q1, "marina", "No RH fazemos algo parecido com tabela dinâmica: junta tudo em uma aba só e soma por código. Demora mais para montar, mas dá uma visão geral.", { p_kind: "experience" });
await help(a1, "caio", "livia", "helena", "marina"); await help(a1b, "caio");
await settle(q1, "caio", a1);
const q2 = await inquire("bruno", "Como saber se o rolamento da esteira vai falhar?", "As esteiras param sem aviso e perdemos quase um turno até trocar a peça. Queria perceber antes.", "maintenance", ["Esteira", "Manutenção"]);
const a2 = await respond(q2, "dora", "Três sinais aparecem antes da quebra: chiado fino na partida, mancal quente ao toque depois de meia hora e pó escuro perto do eixo.\n\nApareceu um deles? Programe a troca para a próxima parada. Com dois, não espere o fim do turno.");
await help(a2, "bruno", "caio", "rafael"); await settle(q2, "bruno", a2);
const q3 = await inquire("livia", "Qual o jeito mais rápido de registrar avaria na entrega?", "O motorista liga, eu anoto e depois passo para o sistema. Às vezes a foto se perde no caminho.", "logistics", ["Entregas"]);
const a3 = await respond(q3, "caio", "O próprio motorista abre o registro pelo celular ainda no cliente e anexa a foto ali. Testamos por duas semanas e nenhuma se perdeu.");
await help(a3, "livia"); await settle(q3, "livia", a3);
ok(await db.livia.rpc("reopen_question", { p_id: q3, p_reason: "O aplicativo mudou e o botão de foto saiu do lugar." }));
const q4 = await inquire("iara", "Como organizar o retorno de quem testou uma tela nova?", "Recebo comentários por mensagem, e-mail e corredor. Na hora de decidir, metade sumiu.", "processes", ["Pesquisa com usuários"]);
await respond(q4, "helena", "Uso uma planilha com três colunas: o que a pessoa tentou, onde parou e o que esperava. Todo retorno entra ali no mesmo dia.", { p_kind: "experience" });
await inquire("marina", "Como montar um roteiro curto para o primeiro dia?", "Cada área recebe quem chega de um jeito. Quero um roteiro de uma página que sirva para todas, com o essencial da manhã e da tarde.", "people", ["Integração"]);
await inquire("dora", "Alguém já mediu o consumo de energia por máquina?", "Preciso comparar o gasto da linha 2 antes e depois da troca dos motores, sem parar a produção.", "production", ["Elétrica industrial"], { p_assignee: uid.bruno });
const guide = { p_id: null, p_version: null, p_tags: [], p_audience: "organization", p_about_company: null, p_about_department: null, p_next_review: null, p_note: null };
ok(await db.helena.rpc("save_article", { ...guide, p_title: "O que conferir antes de entrar na área de carga", p_problem: "Visitantes e colegas de outras áreas nem sempre conhecem as regras da doca.", p_category: "safety", p_tags: ["Segurança do trabalho"],
  p_solution: "1. Vista colete e calçado fechado.\n2. Avise quem coordena o turno.\n3. Ande só pela faixa azul.\n4. Pare e faça contato visual antes de cruzar com uma empilhadeira." }));
ok(await db.helena.rpc("save_article", { ...guide, p_title: "Como pedir acesso a um sistema", p_problem: "Quem chega ou muda de área não sabe a quem pedir acesso.", p_category: "systems", p_solution: "Abra um chamado com o nome do sistema, o motivo e quem coordena você. O acesso costuma sair em um dia útil." }));
await sql(`with t as (select id, row_number() over (order by created_at desc) n from public.questions) update public.questions q set created_at = now() - t.n * t.n * interval '95 minutes' from t where t.id = q.id`);

for (const [x, y] of [["helena", "marina"], ["marina", "helena"], ["livia", "caio"]]) ok(await db[x].rpc("follow_user", { p_user: uid[y], p_follow: true }));
await sql(`with t as (select id, row_number() over (order by created_at desc) n from public.posts) update public.posts p set created_at = now() - t.n * t.n * interval '37 minutes' from t where t.id = p.id`);
console.log("Dados fictícios prontos. Entre com helena.prado@aurora.example.");
process.exit(0);
