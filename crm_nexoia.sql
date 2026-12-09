-- =====================================================================
-- NexoIA · CRM multi-negocio para Supabase
-- Pegá todo este script en Supabase → SQL Editor → Run.
-- n8n escribe con la service_role key (salta RLS).
-- La app en React lee con la anon key + login: cada usuario ve solo
-- los contactos de los negocios a los que pertenece.
-- =====================================================================

-- ---------- Negocios (un registro por cliente de NexoIA) ----------
create table if not exists public.negocios (
  id                 uuid primary key default gen_random_uuid(),
  nombre             text not null,
  rubro              text,
  wa_phone_number_id text unique,          -- Phone Number ID de Meta de ese cliente
  email_dueno        text,
  config             jsonb not null default '{}'::jsonb,  -- info, preguntas, criterios de puntaje
  created_at         timestamptz not null default now()
);

-- ---------- Quién puede ver cada negocio ----------
create table if not exists public.miembros (
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  rol        text not null default 'dueno' check (rol in ('dueno', 'vendedor', 'admin')),
  created_at timestamptz not null default now(),
  primary key (negocio_id, user_id)
);

-- ---------- Contactos captados por el bot ----------
create table if not exists public.contactos (
  id                 bigint generated always as identity primary key,
  negocio_id         uuid not null references public.negocios(id) on delete cascade,
  telefono           text not null,         -- formato WhatsApp: 5491155551234
  canal              text not null default 'WhatsApp',
  nombre             text,
  email              text,
  interes            text,
  respuestas         jsonb not null default '{}'::jsonb,
  estado             text not null default 'Nuevo'
                     check (estado in ('Nuevo', 'Contactado', 'En negociación', 'Ganado', 'Perdido')),
  puntaje            int check (puntaje between 0 and 100),
  temperatura        text check (temperatura in ('caliente', 'tibio', 'frio')),
  resumen            text,
  proximo_paso       text,
  ultimo_mensaje     text,
  ultima_interaccion timestamptz,
  notas              text,
  avisado_caliente   boolean not null default false,  -- para mandar el push una sola vez
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (negocio_id, telefono)             -- clave del upsert desde n8n
);

create index if not exists contactos_negocio_estado_idx
  on public.contactos (negocio_id, estado, puntaje desc);

-- ---------- Tokens de notificaciones push (PWA o Expo) ----------
create table if not exists public.push_tokens (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  token      text not null unique,
  plataforma text not null check (plataforma in ('web', 'expo', 'fcm')),
  created_at timestamptz not null default now()
);

-- ---------- updated_at automático ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists contactos_updated_at on public.contactos;
create trigger contactos_updated_at
  before update on public.contactos
  for each row execute function public.set_updated_at();

-- ---------- Helper para RLS (esquema privado, no expuesto por la API) ----------
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.es_miembro(p_negocio uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.miembros
    where negocio_id = p_negocio and user_id = (select auth.uid())
  );
$$;
revoke all on function private.es_miembro(uuid) from public, anon;
grant execute on function private.es_miembro(uuid) to authenticated;

-- ---------- Row Level Security ----------
alter table public.negocios    enable row level security;
alter table public.miembros    enable row level security;
alter table public.contactos   enable row level security;
alter table public.push_tokens enable row level security;

drop policy if exists "ver mis negocios" on public.negocios;
create policy "ver mis negocios" on public.negocios
  for select to authenticated using (private.es_miembro(id));

drop policy if exists "ver mis membresias" on public.miembros;
create policy "ver mis membresias" on public.miembros
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "ver contactos de mi negocio" on public.contactos;
create policy "ver contactos de mi negocio" on public.contactos
  for select to authenticated using (private.es_miembro(negocio_id));

drop policy if exists "editar contactos de mi negocio" on public.contactos;
create policy "editar contactos de mi negocio" on public.contactos
  for update to authenticated
  using (private.es_miembro(negocio_id))
  with check (private.es_miembro(negocio_id));

drop policy if exists "mis tokens push" on public.push_tokens;
create policy "mis tokens push" on public.push_tokens
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Desde la app solo se pueden cambiar estado y notas (lo demás lo escribe el bot)
revoke update on public.contactos from authenticated;
grant  update (estado, notas) on public.contactos to authenticated;

-- ---------- Realtime: el panel se actualiza solo ----------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'contactos'
  ) then
    alter publication supabase_realtime add table public.contactos;
  end if;
end $$;

-- ---------- Negocio demo (el que usa el flujo de n8n) ----------
insert into public.negocios (id, nombre, rubro, wa_phone_number_id, email_dueno, config)
values (
  '11111111-1111-1111-1111-111111111111',
  'Estética Bella (demo)',
  'centro de estética',
  '1419905147875644',
  'pachajsc@gmail.com',
  jsonb_build_object(
    'info', 'Tratamientos faciales, depilación láser y masajes. Lunes a sábado de 10 a 20 en Belgrano, CABA.',
    'preguntas', jsonb_build_array('¿Qué servicio te interesa?', '¿Para cuándo lo necesitás?', '¿Es tu primera vez con nosotros?'),
    'criterios', 'sube si quiere turno pronto y pidió disponibilidad; baja si solo curiosea'
  )
)
on conflict (id) do nothing;

-- Después de crear tu usuario en Authentication → Users, vinculalo al demo:
-- insert into public.miembros (negocio_id, user_id)
-- values ('11111111-1111-1111-1111-111111111111', '<TU_USER_ID>');
