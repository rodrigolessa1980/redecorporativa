# Relatório da Fase 2

A segunda parte, eventos, e a terceira, dúvidas e conhecimento, estão no fim deste documento.

# Primeira parte: pessoas, feed e comunidades

## Entregue

- **Perfil** com foto, biografia, habilidades, formação, experiências, interesses e disposição para ajudar.
- **Privacidade** por seção, e-mail visível só por escolha, e bloqueio que vale nos dois sentidos.
- **Diretório** que aceita perguntas como "Quem sabe Power BI?", entre empresas, sem revelar o que foi reservado.
- **Feed** geral, pessoal e profissional, com até 4 fotos, audiência, edição com histórico, reações, comentários, respostas, compartilhamento e salvos.
- **Comunidades** com entrada livre, leitura aberta ou só para participantes, responsáveis, capa e arquivamento.
- **Denúncia e moderação** com evidência preservada, justificativa e auditoria.
- **Visual** azul e ciano, com o símbolo da marca redesenhado em vetor. As cores ficam em um só bloco de `app/globals.css`.

## SQL

`20270102100000_people_schema.sql` e `20270102100100_communities_and_posts.sql`, aplicadas do zero em um Supabase local. **Nada foi aplicado em um projeto hospedado.**

## Testes executados em 1º de janeiro de 2027

| Conjunto | Resultado |
| --- | --- |
| Segurança da Fase 2 (`tests/security/social.test.ts`) | 35 de 35 |
| Navegador da Fase 2 (`tests/e2e/social.spec.ts`), com `axe` em 13 telas, claro em 1280 px e escuro em 390 px | 9 de 9 |
| Segurança, unidade e navegador da Fase 1 | 46 de 46 |
| Lint, tipos e build | Sem erros |

## Critérios de aceitação

| Critério | Situação |
| --- | --- |
| AC05, AC06, AC07, AC09, AC10, AC11, AC18, AC23 | Atendidos e testados no que já existe. Comunicados, a quarta aba do feed, chegam com a Central de RH |
| AC21 | Atendido para denúncias e evidências. Recurso e contestação ainda não existem |
| AC29 | Atendido: tudo além do nome é opcional |
| AC08 | Galeria de 31 fotos prevista para a Fase 4 |

## Limitações conhecidas

- Não há vídeo, enquete, marcação de colegas nem seguir assuntos. Marcação entra com as notificações.
- Não há verificação de vírus. As fotos são regravadas pelo servidor, mas quem usar a API diretamente com a própria sessão pode enviar um WebP com metadados à própria pasta.
- Excluir uma publicação a tira do ar sem apagar texto e fotos do banco: falta a política de retenção.
- Fotos enviadas e nunca publicadas, por falha no meio do caminho, podem ficar sem uso. Falta a limpeza periódica.
- Ao editar a audiência para mais pessoas, os comentários já feitos passam a ser vistos por elas.
- Sem notificações, o autor só descobre um comentário ao abrir a publicação.
- O diretório foi testado com poucas pessoas. Falta medir com o tamanho real da organização.

# Segunda parte: eventos

## Entregue

- **Agenda** com próximos, calendário do mês, meus eventos e histórico, com filtro por categoria.
- **Evento** com capa, descrição, local, horário e fuso, público, combinados, vagas e comunidade. Pode começar como rascunho.
- **Resposta** "Vou", "Talvez" ou "Não vou", com lista de espera automática.
- **Evento oficial** para RH e administração, com segunda etapa e auditoria.
- **Conversa** no evento, denúncia e moderação.
- **Cancelamento** com motivo, visível para quem contava com o evento.
- **Arquivo para a agenda do celular**, que lembra um dia e uma hora antes.
- **Próximos eventos** na página inicial e em cada comunidade.

## SQL

`20270103100000_event_types.sql` e `20270103100100_events.sql`, aplicadas do zero em um Supabase local.

## Critérios de aceitação

| Critério | Situação |
| --- | --- |
| AC17 | Atendido. Testado com respostas simultâneas, com uma transação aberta bloqueando a seguinte e com entradas e desistências misturadas. Sem a trava, esses testes falham |
| AC05, AC06, AC21, AC23 | Estendidos e testados para eventos, comentários, capas e denúncias |
| AC29 | Atendido: responder é opcional e a recusa não é mostrada a ninguém |

## Ficou para depois

| Item | Quando |
| --- | --- |
| Aviso de cancelamento, mudança, vaga aberta e lembrete dentro da plataforma | Com as notificações internas, ainda na Fase 2. Hoje a própria tela mostra o aviso |
| Álbum de fotos do evento | Fase 4, eventos avançados |
| Evento que se repete ou dura vários dias, convite individual, lista de presença no dia | Fase 4, se fizer sentido no piloto |

## Limitações conhecidas

- Quem perde o acesso perde a vaga. Se voltar, precisa responder de novo.
- Cada resposta confere todos os participantes do evento. Com 500 pessoas leva cerca de 0,1 segundo no ambiente local. Convém medir de novo antes de um evento para milhares.
- Trocar a capa de um evento oficial cadastrado por outra pessoa deixa o arquivo antigo sem uso. Falta a limpeza periódica.
- Os fusos disponíveis são os quatro do Brasil.

# Terceira parte: dúvidas, soluções e base de conhecimento

## Entregue

- **Dúvida** com contexto, categoria, assuntos, área relacionada, responsável, público e até 4 anexos.
- **Sugestão do que já existe** enquanto a pessoa escreve a pergunta.
- **Aviso em assunto sensível**, como salário, assédio ou saúde: orienta a procurar o canal reservado e pede confirmação antes de publicar.
- **Respostas** como sugestão de solução ou experiência, com complementos e "Me ajudou".
- **Solução aceita**, que vira artigo da base no mesmo passo, com autoria e quem ajudou.
- **Reabertura** com motivo, que sinaliza o artigo para revisão.
- **Base de conhecimento** com busca, categorias e filtros por empresa, departamento, autor e data.
- **Curadoria**: artigos próprios, nova versão, data de revisão e arquivamento. Papel "Curador de conhecimento" por empresa ou para todo o grupo.
- **Denúncia e moderação** de dúvidas, respostas e artigos, com os anexos à vista de quem analisa.

## SQL

`20270105100000_knowledge_types.sql` e `20270105100100_knowledge.sql`, aplicadas do zero em um Supabase local. Dependem das migrations de eventos.

## Critérios de aceitação

| Critério | Situação |
| --- | --- |
| AC12 | Atendido: pergunta, resposta, solução aceita e reabertura, com histórico |
| AC13 | Atendido: a solução aceita vira artigo pesquisável, com autoria e versões |
| AC05, AC06, AC21, AC23 | Estendidos e testados para dúvidas, respostas, artigos e anexos |

## Limitações conhecidas

- Não há verificação de vírus nos anexos. O servidor confere o tipo real e recusa macros, mas quem usar a API diretamente com a própria sessão escapa da conferência do conteúdo e só encontra a lista de tipos permitidos.
- Anexos não podem ser trocados depois de publicados.
- Sem notificações, a pessoa responsável descobre a dúvida na aba "Comigo", e quem perguntou vê a resposta ao abrir a dúvida.
- O sistema indica o canal reservado da empresa, mas ainda não tem um.
- Um artigo pede nova revisão em um ano, prazo que a curadoria pode mudar. O vencimento aparece na tela, sem aviso ativo.

## Testes executados em 1º de janeiro de 2027

| Conjunto | Resultado |
| --- | --- |
| Segurança e unidade, todas as fases | 143 de 143 |
| Navegador, todas as fases, com `axe` em claro 1280 px e escuro 390 px | 33 de 33 |
| Lint, tipos e build | Sem erros |
