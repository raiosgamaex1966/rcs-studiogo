-- Schema do banco de dados para o RCS StudioGo (Leitura Invisível)
-- Execute no SQL Editor do seu projeto Supabase

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text,
  phone text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  email text not null unique,
  phone text,
  status text not null check (status in ('active', 'canceled', 'past_due', 'trialing')),
  provider text not null default 'kiwify',
  external_id text,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_email_idx on public.subscriptions (email);
create index if not exists subscriptions_user_idx on public.subscriptions (user_id);

create table if not exists public.scripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.tutorials (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  duration text not null default '3 min',
  video_url text not null,
  order_index int not null default 0
);

-- Trigger para criar perfil automaticamente ao cadastrar usuário
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do update
    set full_name = coalesce(excluded.full_name, public.profiles.full_name),
        phone = coalesce(excluded.phone, public.profiles.phone);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Habilita Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.scripts enable row level security;
alter table public.tutorials enable row level security;

-- Políticas de acesso
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

create policy "Users can view own subscription"
  on public.subscriptions for select
  using (auth.uid() = user_id or lower(email) = lower(auth.jwt() ->> 'email'));

create policy "Active subscribers manage own scripts"
  on public.scripts for all
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.subscriptions s
      where (s.user_id = auth.uid() or lower(s.email) = lower(auth.jwt() ->> 'email'))
        and s.status in ('active', 'trialing')
        and (s.expires_at is null or s.expires_at > now())
    )
  )
  with check (auth.uid() = user_id);

create policy "Anyone can read tutorials for presentation"
  on public.tutorials for select
  using (true);

create policy "Admins can manage tutorials"
  on public.tutorials for all
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );

-- Bucket de armazenamento para vídeos MP4 das aulas
insert into storage.buckets (id, name, public)
values ('tutorials', 'tutorials', true)
on conflict (id) do nothing;

create policy "Public read tutorial videos"
  on storage.objects for select
  using (bucket_id = 'tutorials');

create policy "Admins can upload tutorial videos"
  on storage.objects for insert
  with check (
    bucket_id = 'tutorials'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );

create policy "Admins can delete tutorial videos"
  on storage.objects for delete
  using (
    bucket_id = 'tutorials'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );
