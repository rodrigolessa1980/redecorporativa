# Operação

Use um projeto Supabase para cada ambiente: desenvolvimento, homologação e produção.

## Publicar o banco

```bash
npx supabase link --project-ref SEU_PROJETO
npx supabase db push --dry-run   # confira antes
npx supabase db push             # não envia os dados fictícios
```

Não use `--include-seed` fora do ambiente local.

## Configurar o Auth no painel

1. **Hooks > Before User Created**: Postgres, schema `private`, função `before_user_created`. Sem isso, o cadastro de domínios externos não é recusado na origem. Eles ainda ficariam sem acesso a dados, mas criariam contas.
2. **Providers > Email**: confirmação de e-mail ligada, código de 6 dígitos, validade de 600 segundos.
3. **Email templates**: em *Confirm signup* e *Magic link*, use `supabase/templates/codigo.html`.
4. **SMTP**: configure um serviço próprio. O envio padrão do Supabase serve só para testes.
5. **Multi-factor**: TOTP ligado para cadastro e verificação.
6. **Rate limits**: a aplicação chama o Auth a partir do servidor, então todos os acessos chegam com o mesmo IP. Ajuste os limites ou adote o [encaminhamento de IP](https://supabase.com/docs/guides/auth/rate-limits/ip-forwarding) antes do piloto.

## Autorizar o primeiro dono da plataforma

Uma única vez por ambiente, no SQL Editor. Aceita e-mail de qualquer domínio:

```sql
select private.authorize_platform_admin('dono@exemplo.com', 'Nome da pessoa');
```

Essa pessoa entra em `/entrar`, configura a verificação em duas etapas e chega a `/plataforma`. Em seguida deve autorizar uma segunda pessoa em **Equipe**: se a única dona perder o aplicativo autenticador, só quem opera o banco consegue removê-lo, em **Authentication > Users**.

## Cadastrar um cliente

1. Em **Termos padrão**, substitua a minuta pelos textos revisados pelo jurídico.
2. Em **Clientes > Cadastrar cliente**, informe nome, domínio e primeiro administrador.
3. Copie o convite e envie. O sistema não manda convites sozinho.

O papel de administrador é entregue quando essa pessoa entra pela primeira vez. Ela também deve dar o papel a uma segunda pessoa: a plataforma não consegue nomear administradores depois do primeiro acesso.

## Publicar a aplicação

Defina `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, rode `npm run build` e `npm start` atrás de HTTPS. A chave secreta não é usada.

## Desligar uma pessoa

Em **Colaboradores > Desligar**, com motivo. Na mesma transação: o vínculo fica inativo, a conta é encerrada, os papéis são retirados, as sessões são apagadas e a ação é auditada. Um token já emitido deixa de ler dados na consulta seguinte. **Contas > Suspender** faz o mesmo de forma temporária e preserva os papéis.

O que a pessoa já viu ou copiou não pode ser recolhido.

## Backup e recuperação

1. Ative os backups diários do Supabase, ou PITR, conforme o plano contratado.
2. Antes de cada publicação: `npx supabase db dump -f backup.sql` e `npx supabase db dump --data-only -f dados.sql`. Guarde fora do repositório.
3. Teste a restauração em um projeto separado antes do piloto. **Esse ensaio ainda não foi feito.**
4. Migrations não são desfeitas: corrija com uma nova. Se houver perda de dados, restaure o backup.

## Checklist de homologação

- [ ] Hook, SMTP, modelos de e-mail e TOTP configurados
- [ ] Domínio externo recusado no ambiente publicado
- [ ] Domínios reais e lista do RH conferidos
- [ ] Termos e política revisados pelo jurídico
- [ ] Dois administradores com verificação em duas etapas
- [ ] Suspensão testada com uma sessão aberta
- [ ] Restauração de backup ensaiada
- [ ] Limites de requisição ajustados
