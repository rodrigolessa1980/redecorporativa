# Relatório da Fase 2, primeira parte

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
