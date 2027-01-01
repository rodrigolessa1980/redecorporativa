# Relatório da Fase 1

## Entregue

- Estrutura de organização, empresas, filiais e departamentos, com isolamento entre organizações no banco.
- Cadastro fechado por domínio exato, entrada por código de e-mail, conferência com a lista do RH e aprovação documentada para exceções.
- Termos versionados, com novo aceite a cada versão, e perfil mínimo.
- Papéis padrão e personalizados, para toda a organização ou por empresa.
- Importação da lista do RH em CSV, suspensão, desligamento imediato, auditoria e indicadores agregados.
- Verificação em duas etapas para toda alteração administrativa.
- Interface clara e escura, para computador e celular.

## SQL

Quatro migrations em `supabase/migrations`, aplicadas do zero em um Supabase local (PostgreSQL 17). **Nada foi aplicado em um projeto hospedado.**

## Testes executados em 1º de janeiro de 2027

| Conjunto | Resultado | Alcance |
| --- | --- | --- |
| Segurança (`tests/security`) | 33 de 33 | RLS, RPCs, isolamento, escalonamento, concorrência e desligamento, com sessões reais de colaboradores e sem service role |
| Unidade (`tests/unit`) | 4 de 4 | Planilha, e-mail e código |
| Navegador (`tests/e2e`) | 9 de 9 | Cadastro, administração, importação, suspensão com sessão aberta, aprovação; `axe` (WCAG A e AA) em 15 telas, claro em 1280 px e escuro em 390 px |
| Lint, tipos e build | Sem erros | |

## Critérios de aceitação

| Critério | Situação |
| --- | --- |
| AC01, AC02, AC03, AC04, AC22 | Atendidos e testados |
| AC05 | Atendido para API e IDs forjados. Arquivos e busca entram com seus módulos |
| AC06, AC07 | Atendidos na parte de estrutura e vínculo. Audiência e privacidade do perfil são da Fase 2 |
| AC24 | Responsividade e acessibilidade testadas. PWA é da Fase 2 |
| AC26 | Migrations reproduzíveis e logs sem dados sensíveis. Restauração de backup documentada, **não ensaiada** |
| AC27 | Concorrência e repetição testadas nas operações desta fase. Limites de requisição: ver abaixo |
| AC29, AC33 | Atendidos: só o nome é obrigatório e nenhuma rede social é pedida |
| Demais | Dependem de módulos das próximas fases |

## Limitações conhecidas

- **Limites de requisição** são os do Supabase Auth, contados por IP. Como as chamadas saem do servidor, todos compartilham o mesmo limite até o ajuste descrito em [Operação](operacao.md).
- Não há limite próprio por pessoa nas RPCs administrativas.
- A posse de um domínio não é verificada por DNS. Isso passa a importar se houver clientes externos.
- Trocar o e-mail de quem já tem conta exige apoio de quem opera o banco.
- Quem perde o aplicativo autenticador precisa de apoio de quem opera o banco.
- Os textos dos termos são minutas e precisam de revisão jurídica.
- Não foram feitos teste de carga nem teste de invasão independente.
