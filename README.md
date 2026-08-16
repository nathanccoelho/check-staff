# CheckStaff

Sistema de credenciamento de staff para eventos, com facial recognition —
sucessor do sistema em Google Apps Script/Sheets, na mesma linha de
qualidade do ClockinApp: React + Vite + Tailwind v4 + Supabase.

**Multi-organização**: o CheckStaff atende várias organizações (clientes)
ao mesmo tempo — cada uma com sua própria base de colaboradores, empresas
terceirizadas, funções e eventos, totalmente isolada das outras. A Varanda
Estaiada é a primeira organização; ao fechar com outro cliente (ex: a
produção de uma banda em turnê), basta criar uma nova organização — sem
mexer em código.

## Como funciona a estrutura de acesso

- **Super admin** (papel global, só você): cria e enxerga todas as
  organizações, em `/super-admin`.
- **Admin de organização**: gerencia só a própria organização (eventos,
  colaboradores, empresas/funções, aprovação de dobra), acessando pelo link
  daquela organização, ex: `checkstaff.app/varanda-estaiada/admin`.
- **Colaborador**: se inscreve em eventos daquela organização e faz
  credenciamento.
- **Totem facial**: um colaborador com papel especial que, ao logar, abre
  direto a câmera de reconhecimento — um por organização.

Uma mesma pessoa que trabalha para duas organizações diferentes se
cadastra (inclusive a facial) separadamente em cada uma — são perfis
independentes, sem dado compartilhado entre organizações.

## Stack

- React 19 + Vite + Tailwind v4
- Supabase (Postgres + Supabase Auth + RLS habilitado desde o início)
- face-api.js (cadastro facial em 3 poses: frente, direita, esquerda)
- react-router-dom, com rotas prefixadas por organização (`/:orgSlug/...`)

## Setup

### 1. Banco de dados (Supabase)

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Vá em **SQL Editor** e rode o conteúdo de
   `supabase/migrations/0001_schema_inicial.sql`.
3. Em **Project Settings > API**, copie a **Project URL** e a **anon
   public key**.

### 2. Variáveis de ambiente

```
cp .env.example .env
```

Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

### 3. Instalar e rodar

```
npm install
npm run dev
```

### 4. Virar super admin (você)

Não existe tela de auto-cadastro de super admin (de propósito — é um
papel sensível). Para criar o seu:

1. No Supabase Dashboard, vá em **Authentication > Users > Add user** e
   crie seu usuário (e-mail + senha).
2. Copie o **UID** desse usuário na lista.
3. No SQL Editor, rode:

```sql
insert into super_admins (auth_user_id) values ('COLE-O-UID-AQUI');
```

4. Acesse `http://localhost:5173/super-admin/login` e entre com esse
   e-mail/senha.

### 5. Criar a primeira organização

Já logado como super admin em `/super-admin`, preencha nome e slug (ex:
"Varanda Estaiada" → `varanda-estaiada`) e clique em criar. O link dessa
organização passa a ser `/varanda-estaiada`.

### 6. Criar o primeiro admin daquela organização

1. Peça para alguém se cadastrar normalmente em `/varanda-estaiada/cadastro`
   (cria o perfil com `role = 'colaborador'` por padrão).
2. Promova essa pessoa a admin **daquela organização específica**:

```sql
update colaboradores
set role = 'admin'
where cpf = '00000000000'
  and organizacao_id = (select id from organizacoes where slug = 'varanda-estaiada');
```

### 7. Criar o totem facial daquela organização

Mesma ideia: cadastre normalmente e depois:

```sql
update colaboradores
set role = 'facial'
where cpf = '00000000000'
  and organizacao_id = (select id from organizacoes where slug = 'varanda-estaiada');
```

## Estrutura

```
src/
  context/
    AuthContext.jsx           -- sessão Supabase (global, sem noção de organização)
    OrganizacaoContext.jsx    -- resolve a organização a partir do slug na URL
    ColaboradorContext.jsx    -- perfil do colaborador NESTA organização
  hooks/
    useFaceModels.js          -- carrega os modelos do face-api.js uma vez
    useSuperAdmin.js          -- checa se o usuário logado é super admin
  components/
    Layout.jsx                 -- navegação principal (dentro de uma organização)
    RotaProtegida.jsx          -- guarda de rota (login / cadastro / admin) escopada à organização
    CapturaFacial3Poses.jsx    -- cadastro facial (frente/direita/esquerda)
  pages/
    SuperAdminLogin.jsx / SuperAdmin.jsx  -- painel global (fora de qualquer organização)
    Login.jsx / Cadastro.jsx              -- dentro de /:orgSlug
    Eventos.jsx                -- lista + inscrição em eventos
    MeusEventos.jsx             -- inscrições do próprio colaborador
    Admin.jsx                   -- empresas/funções, criar evento, dobras (por organização)
    Credenciamento.jsx          -- entrada/saída manual + pulseira (por evento)
    Facial.jsx                  -- modo totem (reconhecimento em tempo real)
supabase/migrations/
  0001_schema_inicial.sql      -- schema completo multi-organização + RLS
```

## Decisões já tomadas (não repetir a discussão)

- **Isolamento total por organização**: colaboradores, empresas
  terceirizadas, funções e eventos pertencem exclusivamente a uma
  organização. Uma pessoa que atua em duas organizações tem dois perfis
  separados (recadastra a facial em cada uma).
- **Super admin é um papel global** (tabela `super_admins`, sem ligação
  com nenhuma organização específica) — separado do `role = 'admin'` de
  `colaboradores`, que é sempre escopado a uma organização só.
- **Login compartilhado entre organizações**: se a mesma pessoa (mesmo
  e-mail) já tem login em outra organização, ao tentar se cadastrar numa
  nova ela reaproveita a sessão/login existente e só cria um novo perfil
  de colaborador — não duplica o login no Supabase Auth.
- **Sem RLS era o maior problema do ClockinApp** — aqui nascemos com
  Supabase Auth de verdade e RLS habilitado em todas as tabelas desde a
  primeira migration, já considerando o isolamento entre organizações.
- **Constraint de inscrição**: `unique (evento_id, colaborador_id, tipo)` —
  permite 1 inscrição normal + 1 de dobra por evento/colaborador. Se essa
  regra mudar, lembrar de atualizar a migration e verificar que qualquer
  `upsert(...).onConflict(...)` no código bate exatamente com essa
  constraint (bug recorrente no ClockinApp: upsert com onConflict numa
  coluna sem constraint única correspondente falha silenciosamente).
- **Login padrão do cadastro**: senha fixa `varanda123` (mesmo padrão do
  sistema antigo). Ajustar esse texto/senha quando não for mais só a
  Varanda usando o sistema.

## Pendências conhecidas desta v1 (próximos passos)

- Tela de cadastro de super admin pela interface (hoje é só via Supabase
  Dashboard + SQL, documentado acima)
- Troca de senha pelo colaborador
- Upload de foto de perfil real no Supabase Storage
- Relatórios (PDF/Excel com `exceljs`) — schema já suporta as queries
  necessárias, tela ainda não construída
- Paginação nas listas quando o volume crescer
- Realtime do Supabase (substituir o polling de 8s da tela de
  Credenciamento por subscription nativa)
- Senha padrão do cadastro (`varanda123`) está hardcoded pensando só na
  Varanda; ao adicionar outras organizações, decidir se cada uma define
  sua própria senha padrão ou se o texto vira algo genérico
