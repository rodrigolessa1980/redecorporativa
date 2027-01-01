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
| Escrita | Nenhuma tabela aceita escrita direta. Só RPCs, que validam vínculo, permissão, escopo, estado e registram auditoria na mesma transação |
| Administração | Toda alteração exige verificação em duas etapas (`aal2`) |
| Escalonamento | Ninguém concede permissão que não possui, altera o próprio acesso ou mexe em quem tem mais poder. A organização nunca fica sem administrador, inclusive em operações simultâneas |
| Auditoria | `audit_logs` não aceita alteração nem exclusão, por gatilho |
| Navegador | CSP com nonce, sem scripts de terceiros, sem incorporação em outros sites |
| Erros | Mensagem clara e código de suporte. Detalhes só no log do servidor |

As funções `SECURITY DEFINER` usam `search_path` vazio, nomes completos e execução revogada de `public` e `anon`. Um teste verifica isso em todas as funções. O linter do Supabase avisa sobre funções `SECURITY DEFINER` no schema `public`: aqui é intencional, são a única porta de escrita.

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

O moderador recebe permissões com a moderação, na Fase 2. Criar uma nova organização não é permissão de ninguém na aplicação: é tarefa de quem opera o banco.

## RPCs

| Quem | Funções |
| --- | --- |
| Qualquer pessoa com sessão | `my_access_state`, `activate_membership`, `submit_membership_request`, `my_pending_terms`, `accept_terms`, `save_my_profile`, `my_context` |
| Administração | `admin_save_organization`, `admin_save_company`, `admin_save_branch`, `admin_save_department`, `configure_domain`, `admin_save_roster`, `admin_import_roster`, `admin_set_roster_status`, `admin_set_membership`, `admin_approve_membership`, `assign_role`, `revoke_role`, `save_role`, `publish_terms`, `admin_metrics` |
| Só no banco | `private.bootstrap_organization` |

Erros de regra chegam com código `P0001` e uma chave estável, como `FORBIDDEN` ou `LAST_ADMIN`. A tradução fica em `lib/errors.ts`. As telas usam Server Actions; rotas `/api` entram quando houver um cliente que precise delas.
