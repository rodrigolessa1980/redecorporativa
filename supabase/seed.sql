-- Dados FICTÍCIOS, só para desenvolvimento local e testes. Não executar em homologação ou produção.
-- Contas em auth.users não são criadas aqui: cada pessoa entra com o código enviado ao Mailpit local.

do $$
declare
  v_aurora uuid; v_boreal uuid; v_alimentos uuid; v_logistica uuid; v_tec uuid; v_boreal_co uuid;
  v_matriz uuid; v_cd uuid; v_rh uuid; v_ops uuid; v_dev uuid; v_bops uuid;
  v_terms text := E'MINUTA PARA DESENVOLVIMENTO. Este texto precisa de revisão jurídica antes do uso real.\n\nO FLOW Connect é de uso exclusivo de colaboradores ativos.\n\nA participação social é voluntária. Ninguém é obrigado a publicar fotos, informar hobbies, participar de comunidades ou conectar redes sociais, e quem não participa não é penalizado.\n\nA conta é individual e não pode ser compartilhada.';
  v_privacy text := E'MINUTA PARA DESENVOLVIMENTO. Este texto precisa de revisão jurídica antes do uso real, inclusive quanto à LGPD.\n\nNesta fase tratamos nome, e-mail corporativo, matrícula, empresa, setor e cargo para confirmar o vínculo. Apelido e biografia são opcionais.\n\nAções administrativas ficam registradas em auditoria. Os prazos de retenção ainda serão definidos pela organização.';
begin
  v_aurora := private.bootstrap_organization('Grupo Aurora', 'grupo-aurora', 'Aurora Alimentos',
    'aurora.example', 'helena.prado@aurora.example', 'Helena Prado', v_terms, v_privacy);
  v_boreal := private.bootstrap_organization('Grupo Boreal', 'grupo-boreal', 'Boreal Energia',
    'boreal.example', 'otavio.reis@boreal.example', 'Otávio Reis', v_terms, v_privacy);

  perform private.authorize_platform_admin('lia.fontes@plataforma.example', 'Lia Fontes');

  select id into v_alimentos from public.companies where org_id = v_aurora;
  select id into v_boreal_co from public.companies where org_id = v_boreal;
  insert into public.companies (org_id, name) values (v_aurora, 'Vértice Logística') returning id into v_logistica;
  insert into public.companies (org_id, name) values (v_aurora, 'Nativa Tecnologia') returning id into v_tec;
  insert into public.allowed_domains (org_id, company_id, domain, status) values
    (v_aurora, v_logistica, 'vertice.example', 'active'),
    (v_aurora, v_tec, 'nativa.example', 'active'),
    (v_aurora, v_tec, 'nativa-antiga.example', 'inactive');

  insert into public.branches (org_id, company_id, name, city, state)
  values (v_aurora, v_alimentos, 'Matriz', 'Curitiba', 'PR') returning id into v_matriz;
  insert into public.branches (org_id, company_id, name, city, state)
  values (v_aurora, v_logistica, 'Centro de Distribuição', 'Joinville', 'SC') returning id into v_cd;
  insert into public.departments (org_id, company_id, branch_id, name)
  values (v_aurora, v_alimentos, v_matriz, 'Recursos Humanos') returning id into v_rh;
  insert into public.departments (org_id, company_id, branch_id, name)
  values (v_aurora, v_logistica, v_cd, 'Operações') returning id into v_ops;
  insert into public.departments (org_id, company_id, name)
  values (v_aurora, v_tec, 'Desenvolvimento') returning id into v_dev;
  insert into public.departments (org_id, company_id, name)
  values (v_boreal, v_boreal_co, 'Operações') returning id into v_bops;

  update public.employee_roster set job_title = 'Gerente de Plataforma', registration_number = '1001',
    branch_id = v_matriz where work_email = 'helena.prado@aurora.example';

  insert into public.employee_roster
    (org_id, company_id, branch_id, department_id, work_email, registration_number, full_name, job_title, hired_on, status) values
    (v_aurora, v_alimentos, v_matriz, v_rh, 'marina.lopes@aurora.example', '1002', 'Marina Lopes', 'Analista de RH', '2019-03-11', 'active'),
    (v_aurora, v_alimentos, v_matriz, null, 'bruno.sales@aurora.example', '1003', 'Bruno Sales', 'Supervisor de Produção', '2021-08-02', 'active'),
    (v_aurora, v_logistica, v_cd, v_ops, 'caio.nunes@vertice.example', '2001', 'Caio Nunes', 'Conferente', '2022-01-17', 'active'),
    (v_aurora, v_logistica, v_cd, v_ops, 'livia.ramos@vertice.example', '2002', 'Lívia Ramos', 'Coordenadora de Frota', '2018-06-25', 'active'),
    (v_aurora, v_tec, null, v_dev, 'rafael.kim@nativa.example', '3001', 'Rafael Kim', 'Desenvolvedor', '2023-05-08', 'active'),
    (v_aurora, v_tec, null, v_dev, 'joana.dias@nativa.example', '3002', 'Joana Dias', 'Analista de Dados', '2020-10-19', 'inactive'),
    (v_boreal, v_boreal_co, null, v_bops, 'tereza.melo@boreal.example', '1002', 'Tereza Melo', 'Técnica de Campo', '2020-02-03', 'active');
end $$;
