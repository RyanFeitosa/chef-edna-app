-- Banco online do app Chef Edna Francysca (Supabase)
-- Cole tudo no SQL Editor do Supabase e clique em "Run". Pode rodar de novo sem problema.

-- Quem pode entrar na área administrativa
create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;
drop policy if exists "admin vê o próprio cadastro" on public.admins;
create policy "admin vê o próprio cadastro" on public.admins for select to authenticated using (user_id = auth.uid());

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

-- Todos os dados do ERP (agenda, documentos, financeiro, estoque, equipe...) num registro só
create table if not exists public.app_state (
  id text primary key default 'principal',
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.app_state enable row level security;
drop policy if exists "só administradores" on public.app_state;
create policy "só administradores" on public.app_state for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Pratos novos cadastrados pela Chef, que aparecem no site para os clientes
create table if not exists public.catalog (
  id text primary key default 'principal',
  frozen jsonb not null default '{}',
  dishes jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.catalog enable row level security;
drop policy if exists "todos leem o cardápio" on public.catalog;
create policy "todos leem o cardápio" on public.catalog for select to anon, authenticated using (true);
drop policy if exists "administradores mudam o cardápio" on public.catalog;
create policy "administradores mudam o cardápio" on public.catalog for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Pedidos feitos no site (congelados e eventos). Visitantes só conseguem enviar, nunca ler.
create table if not exists public.orders (
  id text primary key,
  created_at timestamptz not null default now(),
  data jsonb not null
);
alter table public.orders enable row level security;
drop policy if exists "visitantes enviam pedidos" on public.orders;
create policy "visitantes enviam pedidos" on public.orders for insert to anon, authenticated
  with check (pg_column_size(data) < 20000 and length(id) < 40);
drop policy if exists "administradores leem pedidos" on public.orders;
create policy "administradores leem pedidos" on public.orders for select to authenticated using (public.is_admin());
drop policy if exists "administradores apagam pedidos" on public.orders;
create policy "administradores apagam pedidos" on public.orders for delete to authenticated using (public.is_admin());

-- Avisos em tempo real (celular e computador se atualizam sozinhos)
do $$ begin
  alter publication supabase_realtime add table public.app_state;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null; end $$;

-- Depois de criar o seu usuário em Authentication > Users, troque o e-mail abaixo e rode só esta linha:
-- insert into public.admins (user_id) select id from auth.users where email = 'seu-email@exemplo.com' on conflict do nothing;
