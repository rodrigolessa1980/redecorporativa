# Plano de implementação

## Fases

| Fase | Conteúdo | Situação |
| --- | --- | --- |
| 1. Fundação segura | Estrutura organizacional, autenticação, vínculo, papéis, RLS, termos, desligamento | Em revisão |
| 2. MVP dos quatro pilares | Perfil, diretório, habilidades, comunidades, feed, eventos simples, dúvidas, base de conhecimento, conquistas, RH básico, notificações, moderação, PWA, Conexões Sociais | Em andamento: passos 1 a 4 prontos |
| 3. Piloto de 90 dias | Grupo voluntário, medição e decisão de continuar | Só após homologar a Fase 2 |
| 4. Expansão | Galeria completa, ideias e eventos avançados, enquetes, treinamentos | Backlog |
| 5. Comunicação | Chat, push, e-mail, integrações adicionais | Backlog |
| 6. Inteligência | Busca semântica, assistente, recomendações | Backlog |

### Ordem sugerida dentro da Fase 2

Cada passo é entregue e revisado sozinho.

1. Perfil, privacidade, bloqueio e diretório de pessoas.
2. Publicações, comentários, reações e moderação. Denúncia nasce junto com o conteúdo.
3. Comunidades e eventos simples.
4. Dúvidas, soluções e base de conhecimento.
5. Conquistas, Central de RH e notificações internas.
6. Conexões Sociais e PWA.

### Conexões Sociais

O escopo inicial é **Instagram e LinkedIn**. Strava, YouTube e GitHub ficam para depois. Esta decisão substitui a especificação V1.2, que deixava o LinkedIn como integração futura.

- Cada integração começa pela validação da API, das permissões e das aprovações do provedor. O que a API do LinkedIn permite importar precisa ser confirmado antes de prometer importação automática.
- As tabelas de tokens e estados OAuth ficam no schema `private`, que já existe e não é exposto pela API.
- A etapa opcional entra no cadastro depois do perfil mínimo. Na Fase 1 ela não aparece, para não exibir botões sem função.

## Rotas da Fase 1

| Área | Rotas |
| --- | --- |
| Entrada | `/entrar`, `/validar`, `/pendente`, `/cadastro/termos`, `/cadastro/perfil` |
| Colaborador | `/inicio`, `/configuracoes/perfil`, `/configuracoes/seguranca` |
| Administração | `/admin`, `/admin/organizacoes`, `/admin/empresas`, `/admin/filiais`, `/admin/departamentos`, `/admin/dominios`, `/admin/colaboradores`, `/admin/usuarios`, `/admin/permissoes`, `/admin/termos`, `/admin/auditoria` |

As demais rotas da seção 39 entram com os respectivos módulos.

## Rotas da Fase 2, primeira parte

| Área | Rotas |
| --- | --- |
| Feed | `/inicio`, `/pessoal`, `/profissional`, `/publicar`, `/publicacao/:id`, `/salvos` |
| Pessoas | `/pessoas`, `/perfil/:id`, `/configuracoes/perfil`, `/configuracoes/privacidade` |
| Comunidades | `/comunidades`, `/comunidades/:id` |
| Moderação | `/admin/denuncias` |
| Arquivos | `/midia/:bucket/...`, com a sessão de quem pede |

## Rotas da Fase 2, eventos

| Área | Rotas |
| --- | --- |
| Agenda | `/eventos` (próximos, calendário, meus e histórico), `/eventos/:id` |
| Organização | `/eventos/novo`, `/eventos/:id/editar` |
| Arquivo para o celular | `/eventos/:id/agenda.ics`, com a sessão de quem pede |

## Rotas da Fase 2, dúvidas e conhecimento

| Área | Rotas |
| --- | --- |
| Dúvidas | `/duvidas` (em aberto, resolvidas, minhas, comigo e todas), `/duvidas/nova`, `/duvidas/:id`, `/duvidas/:id/editar` |
| Conhecimento | `/conhecimento`, `/conhecimento/:id` |
| Curadoria | `/conhecimento/novo`, `/conhecimento/:id/editar` |
| Anexos | `/anexo/:id`, com a sessão de quem pede |

## Componentes

- `components/feed`, `components/profile`, `components/communities`, `components/events`, `components/knowledge`: módulos da Fase 2.
- `lib/social`: tipos, rótulos, leitura e tratamento de fotos.
- `components/brand`: marca e ilustração.
- `components/ui`: botão, campo, formulário, janela, lista, avisos e tema.
- `components/layout`: menu lateral, menu do celular e estrutura da página.
- `lib/auth/session.ts`: etapa do cadastro, sessão e permissão de cada página.
- `lib/errors.ts`: tradução de erros, sem detalhe técnico para o usuário.

## Dependências

`next`, `react`, `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `lucide-react` e as fontes Onest e Bricolage Grotesque, servidas pela própria aplicação. Nos testes: `vitest`, `playwright`, `axe-core` e `pg`.

## Decisões que precisam de aprovação

| Decisão | Por que importa | Como está hoje |
| --- | --- | --- |
| Domínios corporativos reais | Ninguém entra sem eles | Dados fictícios |
| Origem da lista do RH | Define quem é colaborador ativo | Importação de CSV e cadastro manual |
| Serviço de envio de e-mail (SMTP) | Sem ele os códigos não chegam aos colaboradores | Só a caixa local de testes |
| Colaboradores sem e-mail | A entrada usa código por e-mail | Precisam de um e-mail individual em domínio autorizado |
| Textos dos termos e da privacidade | Exigem revisão jurídica e LGPD | Minuta marcada como tal |
| Política de retenção | Não inventamos prazos legais | Nada é apagado automaticamente |
| Responsáveis pela curadoria | Revisam artigos e publicam os que não nasceram de uma dúvida | Papel pronto. Enquanto ninguém o recebe, só a administração cuida da base |
| Responsáveis pela moderação | Necessários antes do primeiro conteúdo real | Papel e fila prontos, sem pessoas definidas |
| Permissões finais por empresa | Define o alcance de cada RH | Papéis padrão e personalizados por empresa |
| Hospedagem da aplicação | Necessária para homologação | Não definida |
| Grupo piloto, orçamento e prazo | Necessários para a Fase 3 | Não definidos |
| Aprovações da Meta e do LinkedIn | Condicionam as Conexões Sociais | Não solicitadas |
