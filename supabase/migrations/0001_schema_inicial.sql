-- ==========================================================
-- CheckStaff — schema inicial (multi-organização)
-- Rodar no SQL Editor do Supabase (ou via supabase db push)
--
-- Modelo: cada "organização" (cliente do CheckStaff — ex: Varanda
-- Estaiada, ou a produção de uma banda) é totalmente isolada: sua
-- própria base de colaboradores (com facial), empresas terceirizadas,
-- funções e eventos. Uma pessoa que trabalha para duas organizações
-- diferentes se cadastra (inclusive a facial) em cada uma separadamente.
--
-- Dois níveis de administração:
--   - super_admins: papel global, gerencia todas as organizações (você).
--   - colaboradores.role = 'admin': administra só a própria organização.
--   - colaboradores.role = 'facial': login do totem de reconhecimento
--     facial daquela organização (abre direto a câmera, sem menu).
-- ==========================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------
-- Organizações (tenants)
-- ----------------------------------------------------------
create table organizacoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  slug text not null unique,  -- usado na URL: checkstaff.app/<slug>
  criado_em timestamptz not null default now()
);

-- ----------------------------------------------------------
-- Super admins — papel global, independente de qualquer organização.
-- Não existe cadastro por tela para isso: adicionar/remover é feito
-- direto no SQL Editor do Supabase (ver README), como medida de segurança.
-- ----------------------------------------------------------
create table super_admins (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);

-- ----------------------------------------------------------
-- Colaboradores — escopados por organização. A mesma pessoa (mesmo
-- CPF, ou até mesmo e-mail de login) pode ter um registro em cada
-- organização em que atua; são perfis independentes, cada um com sua
-- própria facial cadastrada.
-- ----------------------------------------------------------
create table colaboradores (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references organizacoes(id) on delete cascade,
  auth_user_id uuid references auth.users(id) on delete cascade,
  nome text not null,
  cpf text not null,
  email text,
  telefone text,
  role text not null default 'colaborador' check (role in ('colaborador', 'admin', 'facial')),
  face_descriptor jsonb,          -- array de 128 floats (face-api.js)
  face_cadastrada_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (organizacao_id, cpf),
  unique (organizacao_id, auth_user_id)
);

create index idx_colaboradores_org_cpf on colaboradores (organizacao_id, cpf);
create index idx_colaboradores_auth_user_id on colaboradores (auth_user_id);

-- ----------------------------------------------------------
-- Empresas terceirizadas e funções — próprias de cada organização
-- (antes eram listas fixas no HTML; agora editáveis pelo admin de
-- cada organização, sem se misturar com as de outra organização).
-- ----------------------------------------------------------
create table empresas (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references organizacoes(id) on delete cascade,
  nome text not null,
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (organizacao_id, nome)
);

create table funcoes (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references organizacoes(id) on delete cascade,
  nome text not null,
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (organizacao_id, nome)
);

-- ----------------------------------------------------------
-- Eventos
-- ----------------------------------------------------------
create table eventos (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references organizacoes(id) on delete cascade,
  nome text not null,
  data date not null,
  hora_inicio time not null,
  hora_fim time not null,
  local text not null,
  criado_por uuid references colaboradores(id),
  criado_em timestamptz not null default now()
);

create index idx_eventos_org_data on eventos (organizacao_id, data);

-- ----------------------------------------------------------
-- Inscrições
-- 'tipo' distingue a inscrição normal da inscrição criada por uma dobra
-- aprovada. Não precisa de organizacao_id própria: ela é sempre a mesma
-- do evento (e o colaborador referenciado já pertence a essa organização
-- — a aplicação garante isso ao criar a inscrição).
-- ----------------------------------------------------------
create table inscricoes (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references eventos(id) on delete cascade,
  colaborador_id uuid not null references colaboradores(id) on delete cascade,
  empresa_id uuid references empresas(id),
  funcao_id uuid references funcoes(id),
  tipo text not null default 'normal' check (tipo in ('normal', 'dobra')),
  criado_em timestamptz not null default now(),
  unique (evento_id, colaborador_id, tipo)
);

create index idx_inscricoes_evento on inscricoes (evento_id);
create index idx_inscricoes_colaborador on inscricoes (colaborador_id);

-- ----------------------------------------------------------
-- Credenciamento (entrada/saída no dia do evento)
-- ----------------------------------------------------------
create table credenciamento (
  id uuid primary key default gen_random_uuid(),
  inscricao_id uuid not null unique references inscricoes(id) on delete cascade,
  entrada timestamptz,
  saida timestamptz,
  status text not null default 'pendente' check (status in ('pendente', 'em_operacao', 'finalizado')),
  metodo text check (metodo in ('manual', 'facial')),
  registrado_por text,
  pulseira text,
  atualizado_em timestamptz not null default now()
);

create index idx_credenciamento_inscricao on credenciamento (inscricao_id);
create index idx_credenciamento_status on credenciamento (status);

-- ----------------------------------------------------------
-- Solicitações de dobra
-- ----------------------------------------------------------
create table solicitacoes_dobra (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references eventos(id) on delete cascade,
  colaborador_id uuid not null references colaboradores(id) on delete cascade,
  empresa_id uuid references empresas(id),
  funcao_id uuid references funcoes(id),
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado')),
  solicitado_em timestamptz not null default now(),
  aprovado_por uuid references colaboradores(id),
  aprovado_em timestamptz
);

create index idx_dobra_evento_colaborador on solicitacoes_dobra (evento_id, colaborador_id);

-- ==========================================================
-- Funções auxiliares para RLS
-- ==========================================================

-- true se o usuário logado é super admin (papel global)
create or replace function sou_super_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (select 1 from super_admins where auth_user_id = auth.uid());
$$;

-- true se o usuário logado é admin da organização informada
create or replace function sou_admin_da_organizacao(org_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from colaboradores
    where auth_user_id = auth.uid() and organizacao_id = org_id and role = 'admin'
  );
$$;

-- true se o usuário logado pode operar o credenciamento daquela
-- organização (admin OU o totem facial daquela organização)
create or replace function pode_credenciar(org_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from colaboradores
    where auth_user_id = auth.uid() and organizacao_id = org_id and role in ('admin', 'facial')
  );
$$;

-- true se o colaborador informado é o próprio usuário logado
create or replace function e_meu_colaborador(colab_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from colaboradores where id = colab_id and auth_user_id = auth.uid()
  );
$$;

-- true se o usuário logado pertence (é colaborador) daquela organização
create or replace function pertenco_a_organizacao(org_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from colaboradores where auth_user_id = auth.uid() and organizacao_id = org_id
  );
$$;

-- ==========================================================
-- RLS
-- ==========================================================

alter table organizacoes enable row level security;
alter table super_admins enable row level security;
alter table colaboradores enable row level security;
alter table empresas enable row level security;
alter table funcoes enable row level security;
alter table eventos enable row level security;
alter table inscricoes enable row level security;
alter table credenciamento enable row level security;
alter table solicitacoes_dobra enable row level security;

-- organizacoes: super admin gerencia tudo; colaborador só lê a própria
create policy "leitura da própria organização" on organizacoes
  for select using (sou_super_admin() or pertenco_a_organizacao(id));

create policy "super admin gerencia organizações" on organizacoes
  for all using (sou_super_admin()) with check (sou_super_admin());

-- super_admins: não exposto por policy nenhuma para authenticated/anon —
-- gerenciar é feito via SQL Editor (service role), de propósito.

-- colaboradores
create policy "vê o próprio registro ou admins da org" on colaboradores
  for select using (
    auth_user_id = auth.uid()
    or sou_admin_da_organizacao(organizacao_id)
    or sou_super_admin()
  );

create policy "edita o próprio registro ou admins da org" on colaboradores
  for update using (
    auth_user_id = auth.uid()
    or sou_admin_da_organizacao(organizacao_id)
    or sou_super_admin()
  );

create policy "cadastro de colaborador" on colaboradores
  for insert with check (
    auth_user_id = auth.uid()
    or sou_admin_da_organizacao(organizacao_id)
    or sou_super_admin()
  );

-- empresas / funções: leitura para quem pertence à organização; escrita só admin/super admin
create policy "leitura de empresas da organização" on empresas
  for select using (pertenco_a_organizacao(organizacao_id) or sou_super_admin());

create policy "admin gerencia empresas" on empresas
  for all using (sou_admin_da_organizacao(organizacao_id) or sou_super_admin())
  with check (sou_admin_da_organizacao(organizacao_id) or sou_super_admin());

create policy "leitura de funções da organização" on funcoes
  for select using (pertenco_a_organizacao(organizacao_id) or sou_super_admin());

create policy "admin gerencia funções" on funcoes
  for all using (sou_admin_da_organizacao(organizacao_id) or sou_super_admin())
  with check (sou_admin_da_organizacao(organizacao_id) or sou_super_admin());

-- eventos: leitura para quem pertence à organização; escrita só admin/super admin
create policy "leitura de eventos da organização" on eventos
  for select using (pertenco_a_organizacao(organizacao_id) or sou_super_admin());

create policy "admin gerencia eventos" on eventos
  for all using (sou_admin_da_organizacao(organizacao_id) or sou_super_admin())
  with check (sou_admin_da_organizacao(organizacao_id) or sou_super_admin());

-- inscrições: colaborador vê/cria as suas; admin da organização do evento gerencia todas
create policy "vê suas inscrições ou é admin do evento" on inscricoes
  for select using (
    e_meu_colaborador(colaborador_id)
    or sou_admin_da_organizacao((select organizacao_id from eventos where eventos.id = inscricoes.evento_id))
    or sou_super_admin()
  );

create policy "cria sua própria inscrição" on inscricoes
  for insert with check (
    e_meu_colaborador(colaborador_id)
    or sou_admin_da_organizacao((select organizacao_id from eventos where eventos.id = inscricoes.evento_id))
    or sou_super_admin()
  );

create policy "admin gerencia inscrições" on inscricoes
  for update using (
    sou_admin_da_organizacao((select organizacao_id from eventos where eventos.id = inscricoes.evento_id))
    or sou_super_admin()
  );

create policy "admin exclui inscrições" on inscricoes
  for delete using (
    sou_admin_da_organizacao((select organizacao_id from eventos where eventos.id = inscricoes.evento_id))
    or sou_super_admin()
  );

-- credenciamento: colaborador vê o seu; admin/totem facial da organização gerenciam
create policy "vê seu credenciamento ou é admin/facial da org" on credenciamento
  for select using (
    sou_super_admin()
    or exists (
      select 1 from inscricoes
      join eventos on eventos.id = inscricoes.evento_id
      where inscricoes.id = credenciamento.inscricao_id
      and (e_meu_colaborador(inscricoes.colaborador_id) or pode_credenciar(eventos.organizacao_id))
    )
  );

create policy "admin ou facial gerencia credenciamento" on credenciamento
  for all using (
    sou_super_admin()
    or exists (
      select 1 from inscricoes
      join eventos on eventos.id = inscricoes.evento_id
      where inscricoes.id = credenciamento.inscricao_id
      and pode_credenciar(eventos.organizacao_id)
    )
  )
  with check (
    sou_super_admin()
    or exists (
      select 1 from inscricoes
      join eventos on eventos.id = inscricoes.evento_id
      where inscricoes.id = credenciamento.inscricao_id
      and pode_credenciar(eventos.organizacao_id)
    )
  );

-- solicitações de dobra: colaborador cria/vê as suas; admin da organização decide
create policy "vê suas dobras ou é admin da org" on solicitacoes_dobra
  for select using (
    e_meu_colaborador(colaborador_id)
    or sou_admin_da_organizacao((select organizacao_id from eventos where eventos.id = solicitacoes_dobra.evento_id))
    or sou_super_admin()
  );

create policy "solicita dobra" on solicitacoes_dobra
  for insert with check (e_meu_colaborador(colaborador_id));

create policy "admin decide dobras" on solicitacoes_dobra
  for update using (
    sou_admin_da_organizacao((select organizacao_id from eventos where eventos.id = solicitacoes_dobra.evento_id))
    or sou_super_admin()
  );
