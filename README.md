# FLOW Connect

Plataforma de integração humana e inteligência coletiva, exclusiva para colaboradores.
Conectar pessoas. Compartilhar conhecimento. Valorizar conquistas.

**Estado atual: Fase 2, em andamento.** Sobre a fundação segura da Fase 1, já funcionam perfil, privacidade, diretório de pessoas, feed pessoal e profissional, comunidades, eventos, dúvidas, base de conhecimento, bloqueio, denúncia e moderação. Conquistas, RH, notificações e redes sociais ainda não existem e por isso não aparecem na interface.

| Documento | Conteúdo |
| --- | --- |
| [Plano](docs/plano.md) | Fases, rotas, componentes, dependências e decisões que faltam |
| [Arquitetura](docs/arquitetura.md) | Modelo relacional, segurança, matriz de permissões e RPCs |
| [Operação](docs/operacao.md) | Publicação, primeiro administrador, desligamento, backup e homologação |
| [Relatório da Fase 1](docs/fase-1.md) | O que foi entregue, o que foi testado e as limitações |
| [Relatório da Fase 2](docs/fase-2.md) | Pessoas, feed e comunidades; eventos; dúvidas e conhecimento |

## Rodar no seu computador

Requer Node 22 e Docker.

```bash
npm install
npm run db:start            # Supabase local com migrations e dados fictícios
cp .env.example .env.local  # preencha com os valores de: npx supabase status
npm run db:demo             # opcional: pessoas e publicações fictícias; APAGA os dados locais
npm run dev
```

Abra http://127.0.0.1:3000 e entre com `helena.prado@aurora.example` (administradora) ou `caio.nunes@vertice.example` (colaborador). Os códigos chegam na caixa local, em http://127.0.0.1:54324.

## Verificar

```bash
npm run lint && npm run typecheck
npm test            # validação e segurança; APAGA os dados do Supabase local
npm run build && npm run test:e2e
```

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Supabase (PostgreSQL 17, Auth, Storage).
