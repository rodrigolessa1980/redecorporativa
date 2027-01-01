// Preenche o Supabase LOCAL com pessoas, comunidades e publicações fictícias. APAGA os dados que houver nele.
// Uso: npm run db:demo. Tudo passa pelas mesmas funções que a aplicação usa, com a sessão de cada pessoa.
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { activate, id, resetData, sql } from "../tests/helpers/local.ts";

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
for (const [x, y] of [["helena", "marina"], ["marina", "helena"], ["livia", "caio"]]) ok(await db[x].rpc("follow_user", { p_user: uid[y], p_follow: true }));
await sql(`with t as (select id, row_number() over (order by created_at desc) n from public.posts) update public.posts p set created_at = now() - t.n * t.n * interval '37 minutes' from t where t.id = p.id`);
console.log("Dados fictícios prontos. Entre com helena.prado@aurora.example.");
process.exit(0);
