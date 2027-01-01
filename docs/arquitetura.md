# Arquitetura

## Modelo relacional

```mermaid
erDiagram
  organizations ||--o{ companies : possui
  companies ||--o{ branches : possui
  companies ||--o{ departments : possui
  branches |o--o{ departments : agrupa
  organizations ||--o{ allowed_domains : autoriza
  companies ||--o{ employee_roster : emprega
  branches |o--o{ employee_roster : lota
  departments |o--o{ employee_roster : lota
  employee_roster |o--o| users : comprova
  auth_users ||--o| users : autentica
  users ||--o| profiles : tem
  users ||--o{ user_roles : recebe
  roles ||--o{ user_roles : define
  roles ||--o{ role_permissions : reune
  permissions ||--o{ role_permissions : compoe
  organizations ||--o{ terms_versions : publica
  terms_versions ||--o{ terms_acceptances : registra
  users ||--o{ terms_acceptances : aceita
  organizations ||--o{ audit_logs : registra
```

- **Uma fonte para os dados oficiais.** Empresa, filial, departamento, cargo e matrícula vivem só em `employee_roster`. `users` guarda a conta e sua situação; `profiles` guarda o que a pessoa escreve sobre si.
- **Organizações não se misturam.** As chaves estrangeiras são compostas com `org_id`. Um relacionamento entre organizações é recusado pelo banco, mesmo que a aplicação erre.
- **Um domínio pertence a uma só organização**, e a comparação é por igualdade exata.

## Como o acesso é decidido

`private.access_state` relê o banco em toda consulta. O acesso só existe quando tudo abaixo é verdade: e-mail confirmado, conta ativa, organização e empresa ativas, domínio ativo, vínculo ativo na lista oficial, mesmo e-mail na conta e no vínculo, e termos vigentes aceitos. Um JWT antigo não vale como prova de nada além da identidade.

```mermaid
flowchart LR
  A[E-mail] --> B{Domínio ativo?}
  B -- não --> X[Cadastro recusado]
  B -- sim --> C[Código por e-mail]
  C --> D{Está na lista ativa?}
  D -- não --> P[Pendente: aprovação documentada]
  P --> T
  D -- sim --> T[Aceite dos termos]
  T --> F[Perfil mínimo] --> I[Início]
```

## Camadas de proteção

| Camada | Regra |
| --- | --- |
| Cadastro | O hook `private.before_user_created` recusa domínio externo, subdomínio não cadastrado, sufixo parecido e apelidos com `+` |
| Sessão | O token fica em cookie `HttpOnly`. A sessão precisa ter nascido de um código: contas abertas por senha são negadas, o que impede pré-cadastrar o e-mail de um colega |
| Leitura | RLS em todas as tabelas, negando por padrão. `anon` não lê nada |
| Escrita | Nenhuma tabela aceita escrita direta; fotos entram só na pasta da própria pessoa. Só RPCs, que validam vínculo, permissão, escopo, estado e registram auditoria na mesma transação |
| Administração | Toda alteração exige verificação em duas etapas (`aal2`) |
| Escalonamento | Ninguém concede permissão que não possui, altera o próprio acesso ou mexe em quem tem mais poder. A organização nunca fica sem administrador, inclusive em operações simultâneas |
| Auditoria | `audit_logs` não aceita alteração nem exclusão, por gatilho |
| Navegador | CSP com nonce, sem scripts de terceiros, sem incorporação em outros sites |
| Erros | Mensagem clara e código de suporte. Detalhes só no log do servidor |

As funções `SECURITY DEFINER` usam `search_path` vazio, nomes completos e execução revogada de `public` e `anon`. Um teste verifica isso em todas as funções. O linter do Supabase avisa sobre funções `SECURITY DEFINER` no schema `public`: aqui é intencional, são a única porta de escrita.

## Pessoas, publicações e comunidades

```mermaid
erDiagram
  users ||--o{ user_skills : tem
  skills ||--o{ user_skills : nomeia
  users ||--o{ user_interests : tem
  interests ||--o{ user_interests : nomeia
  users ||--o{ profile_items : descreve
  users ||--o| privacy_settings : decide
  users ||--o{ follows : segue
  users ||--o{ blocks : bloqueia
  users ||--o{ posts : publica
  communities |o--o{ posts : reune
  communities ||--o{ community_members : recebe
  posts ||--o{ post_media : ilustra
  posts ||--o{ post_revisions : historico
  posts ||--o{ comments : recebe
  posts ||--o{ reactions : recebe
  posts |o--o{ posts : compartilha
  users ||--o{ reports : denuncia
```

- **Uma regra de leitura.** `private.can_view_post` decide para feed, perfil, comunidade, comentários, reações, favoritos, compartilhamentos e arquivos. Não há segunda versão da regra.
- **Audiência congelada.** A publicação guarda empresa, filial e departamento do momento. Mudar de setor não abre o que foi publicado antes.
- **Conexão é recíproca.** Só existe quando as duas pessoas se seguem.
- **Perfil de colegas só por função.** As tabelas de habilidades, interesses e privacidade mostram a cada pessoa apenas as próprias linhas. `get_profile` e `search_people` aplicam a privacidade, e a busca não procura no que quem pergunta não pode ver.
- **Compartilhar não amplia.** O compartilhamento aponta para o original, e cada leitor precisa alcançá-lo.
- **Comunidade nunca sem responsável.** A última pessoa responsável não sai sem indicar outra ou arquivar. No desligamento, assume o participante ativo mais antigo; sem ninguém, a comunidade é arquivada.
- **Quem perde o acesso some na hora**, com suas publicações. Nada é apagado, e a reativação traz tudo de volta.
- **Fotos.** O servidor decodifica e regrava em WebP, sem metadados. Os buckets são privados, e `/midia` entrega o arquivo com a sessão de quem pede. O navegador guarda a foto por até 5 minutos.
- **Reações** mostram totais por publicação. Quem reagiu não é exposto e não há ranking.

## Eventos

```mermaid
erDiagram
  users ||--o{ events : organiza
  communities |o--o{ events : reune
  events ||--o{ event_participants : recebe
  users ||--o{ event_participants : responde
  events |o--o{ comments : recebe
```

- **Vagas.** Só `private.settle_event` ocupa vaga, e sempre com a linha do evento travada. Respostas ao mesmo evento acontecem uma de cada vez. Quem confirma entra no fim da fila e é chamado na mesma transação se houver lugar, então ninguém passa na frente.
- **A vaga volta sozinha** quando a pessoa desiste, é suspensa ou desligada, muda de setor, sai da comunidade, é bloqueada ou deixa de ser conexão de quem organiza. Se quem organiza um evento pessoal for suspenso, o evento some e volta com as respostas preservadas.
- **Uma regra de leitura.** `private.can_open_event` decide para agenda, página, comentários, tabela e capa.
- **Recusas são invisíveis.** Nem quem organiza sabe quem disse não. "Talvez" e a fila aparecem só para quem organiza.
- **Evento oficial** pertence à empresa: exige `events.manage` e segunda etapa, fica na auditoria, pode ser alterado por outra pessoa com a permissão e não some com bloqueio nem com a saída de quem o cadastrou.
- **Público travado** depois da primeira resposta ou comentário de outra pessoa.
- **Horário do local.** Data e horas são guardadas com o fuso do evento e mostradas assim para todos. "Concluído" é calculado, não gravado.
- **Comentários** usam a mesma tabela das publicações, com exatamente um alvo por comentário.

## Matriz de permissões

Cada papel pode valer para toda a organização ou para uma empresa.

| Permissão | Colaborador | RH | Moderador | Administrador |
| --- | :-: | :-: | :-: | :-: |
| `members.read` consultar colaboradores | | ● | | ● |
| `members.manage` cadastrar, aprovar, suspender, desligar | | ● | | ● |
| `metrics.read` indicadores agregados | | ● | | ● |
| `org.manage`, `structure.manage`, `domains.manage` | | | | ● |
| `roles.assign`, `roles.manage` | | | | ● |
| `terms.manage`, `audit.read` | | | | ● |
| `events.manage` eventos oficiais | | ● | | ● |
| `content.moderate` analisar denúncias | | | ● | ● |

Quem modera alcança só o escopo do papel, não vê casos em que é parte e precisa da segunda etapa para decidir. Criar uma nova organização não é permissão de ninguém na aplicação: é tarefa de quem opera o banco.

## RPCs

| Quem | Funções |
| --- | --- |
| Qualquer pessoa com sessão | `my_access_state`, `activate_membership`, `submit_membership_request`, `my_pending_terms`, `accept_terms`, `save_my_profile`, `my_context` |
| Pessoas | `get_profile`, `my_profile`, `search_people`, `suggestions`, `tag_suggestions`, `save_my_professional`, `save_my_personal`, `save_my_privacy`, `set_my_avatar`, `follow_user`, `block_user`, `my_blocks` |
| Publicações | `feed`, `get_post`, `create_post`, `edit_post`, `set_post_status`, `react`, `save_post`, `post_comments`, `add_comment`, `delete_comment`, `like_comment`, `report_content` |
| Comunidades | `list_communities`, `get_community`, `save_community`, `set_community_cover`, `join_community`, `leave_community`, `set_community_role`, `archive_community` |
| Eventos | `list_events`, `get_event`, `save_event`, `rsvp_event`, `cancel_event`, `delete_event_draft`, `event_comments`, `add_event_comment` |
| Moderação | `moderation_queue`, `decide_report` |
| Administração | `admin_save_organization`, `admin_save_company`, `admin_save_branch`, `admin_save_department`, `configure_domain`, `admin_save_roster`, `admin_import_roster`, `admin_set_roster_status`, `admin_set_membership`, `admin_approve_membership`, `assign_role`, `revoke_role`, `save_role`, `publish_terms`, `admin_metrics` |
| Só no banco | `private.bootstrap_organization` |

Erros de regra chegam com código `P0001` e uma chave estável, como `FORBIDDEN` ou `LAST_ADMIN`. A tradução fica em `lib/errors.ts`. As telas usam Server Actions; rotas `/api` entram quando houver um cliente que precise delas.
