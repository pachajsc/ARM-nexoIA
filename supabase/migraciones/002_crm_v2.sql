-- =====================================================================
-- NexoIA CRM · Migración v2 (sobre crm_nexoia.sql)
-- Pegá todo en Supabase → SQL Editor → Run. Se puede correr más de una vez.
--
-- Qué agrega:
--   1. contactos: seguimiento, valor, cierre, motivo de pérdida, asignado, origen, etiquetas
--   2. mensajes:    historial de la conversación (se llena solo desde ultimo_mensaje)
--   3. actividades: historial de cambios (creado, estado, temperatura, nota, etc.)
--   4. miembros_de(): lista del equipo de un negocio (para "asignar a")
--   5. Permisos de edición para las columnas nuevas desde la app
--
-- No rompe n8n: el upsert de guardar_contacto sigue igual (mismas columnas,
-- misma clave negocio_id + telefono). Todo lo nuevo es opcional o tiene default.
-- =====================================================================

begin;

-- ---------- 1. Columnas nuevas en contactos ----------
alter table public.contactos
  add column if not exists seguimiento_at timestamptz,                 -- próximo contacto agendado
  add column if not exists valor          numeric(12,2) check (valor >= 0), -- monto de la venta
  add column if not exists moneda         text not null default 'ARS',
  add column if not exists motivo_perdida text,
  add column if not exists cerrado_at     timestamptz,                 -- lo completa un trigger
  add column if not exists asignado_a     uuid references auth.users(id) on delete set null,
  add column if not exists origen         text,                        -- ej: 'Web - Hablemos', 'Cupón'
  add column if not exists etiquetas      text[] not null default '{}';

create index if not exists contactos_seguimiento_idx
  on public.contactos (negocio_id, seguimiento_at)
  where seguimiento_at is not null;

create index if not exists contactos_asignado_idx
  on public.contactos (asignado_a)
  where asignado_a is not null;

-- ---------- 2. Historial de mensajes ----------
create table if not exists public.mensajes (
  id          bigint generated always as identity primary key,
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  telefono    text not null,
  contacto_id bigint references public.contactos(id) on delete cascade, -- se completa solo
  autor       text not null check (autor in ('cliente', 'bot', 'equipo')),
  texto       text not null,
  created_at  timestamptz not null default now()
);

create index if not exists mensajes_contacto_idx on public.mensajes (contacto_id, created_at desc);
create index if not exists mensajes_tel_idx      on public.mensajes (negocio_id, telefono, created_at desc);

-- ---------- 3. Historial de actividad ----------
create table if not exists public.actividades (
  id          bigint generated always as identity primary key,
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  contacto_id bigint not null references public.contactos(id) on delete cascade,
  tipo        text not null check (tipo in (
                'creado', 'estado', 'temperatura', 'nota', 'seguimiento',
                'asignado', 'valor', 'llamada', 'comentario')),
  detalle     jsonb not null default '{}'::jsonb,
  user_id     uuid references auth.users(id) on delete set null,  -- null = bot / sistema
  created_at  timestamptz not null default now()
);

create index if not exists actividades_contacto_idx on public.actividades (contacto_id, created_at desc);

-- ---------- 4. Triggers ----------

-- 4a. Antes de guardar: fecha de cierre y validación de asignado
create or replace function public.contactos_antes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.estado in ('Ganado', 'Perdido') then
    if tg_op = 'INSERT' or old.estado is distinct from new.estado then
      new.cerrado_at := now();
    end if;
  else
    new.cerrado_at := null;
  end if;

  if new.asignado_a is not null and not exists (
    select 1 from public.miembros m
    where m.negocio_id = new.negocio_id and m.user_id = new.asignado_a
  ) then
    raise exception 'El usuario asignado no es miembro de este negocio';
  end if;

  return new;
end $$;

drop trigger if exists contactos_antes on public.contactos;
create trigger contactos_antes
  before insert or update on public.contactos
  for each row execute function public.contactos_antes();

-- 4b. Después de guardar: registra mensajes y actividad
create or replace function public.contactos_historial()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  quien uuid := (select auth.uid());  -- null cuando escribe n8n con la secret key
begin
  if tg_op = 'INSERT' then
    insert into public.actividades (negocio_id, contacto_id, tipo, detalle, user_id)
    values (new.negocio_id, new.id, 'creado', jsonb_build_object('canal', new.canal), quien);

    -- Vincula mensajes que llegaron antes de que existiera la ficha
    update public.mensajes set contacto_id = new.id
    where negocio_id = new.negocio_id and telefono = new.telefono and contacto_id is null;
  else
    if old.estado is distinct from new.estado then
      insert into public.actividades (negocio_id, contacto_id, tipo, detalle, user_id)
      values (new.negocio_id, new.id, 'estado', jsonb_build_object('de', old.estado, 'a', new.estado), quien);
    end if;
    if old.temperatura is distinct from new.temperatura then
      insert into public.actividades (negocio_id, contacto_id, tipo, detalle, user_id)
      values (new.negocio_id, new.id, 'temperatura',
              jsonb_build_object('de', old.temperatura, 'a', new.temperatura, 'puntaje', new.puntaje), quien);
    end if;
    if old.notas is distinct from new.notas then
      insert into public.actividades (negocio_id, contacto_id, tipo, detalle, user_id)
      values (new.negocio_id, new.id, 'nota', jsonb_build_object('texto', new.notas), quien);
    end if;
    if old.seguimiento_at is distinct from new.seguimiento_at then
      insert into public.actividades (negocio_id, contacto_id, tipo, detalle, user_id)
      values (new.negocio_id, new.id, 'seguimiento', jsonb_build_object('fecha', new.seguimiento_at), quien);
    end if;
    if old.asignado_a is distinct from new.asignado_a then
      insert into public.actividades (negocio_id, contacto_id, tipo, detalle, user_id)
      values (new.negocio_id, new.id, 'asignado', jsonb_build_object('a', new.asignado_a), quien);
    end if;
    if old.valor is distinct from new.valor then
      insert into public.actividades (negocio_id, contacto_id, tipo, detalle, user_id)
      values (new.negocio_id, new.id, 'valor', jsonb_build_object('valor', new.valor, 'moneda', new.moneda), quien);
    end if;
  end if;

  -- Historial del cliente: guarda ultimo_mensaje cuando cambia.
  -- Evita duplicar si n8n ya lo insertó en mensajes en los últimos 10 minutos.
  if new.ultimo_mensaje is not null
     and (tg_op = 'INSERT' or old.ultimo_mensaje is distinct from new.ultimo_mensaje)
     and not exists (
       select 1 from public.mensajes x
       where x.negocio_id = new.negocio_id and x.telefono = new.telefono
         and x.autor = 'cliente' and x.texto = new.ultimo_mensaje
         and x.created_at > now() - interval '10 minutes'
     ) then
    insert into public.mensajes (negocio_id, telefono, contacto_id, autor, texto, created_at)
    values (new.negocio_id, new.telefono, new.id, 'cliente', new.ultimo_mensaje,
            coalesce(new.ultima_interaccion, now()));
  end if;

  return null;
end $$;

drop trigger if exists contactos_historial on public.contactos;
create trigger contactos_historial
  after insert or update on public.contactos
  for each row execute function public.contactos_historial();

-- 4c. Mensajes que inserta n8n (opcional): completa contacto_id solo
create or replace function public.mensajes_vincular()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.contacto_id is null then
    select c.id into new.contacto_id from public.contactos c
    where c.negocio_id = new.negocio_id and c.telefono = new.telefono;
  end if;
  return new;
end $$;

drop trigger if exists mensajes_vincular on public.mensajes;
create trigger mensajes_vincular
  before insert on public.mensajes
  for each row execute function public.mensajes_vincular();

revoke execute on function public.contactos_antes()     from public, anon, authenticated;
revoke execute on function public.contactos_historial() from public, anon, authenticated;
revoke execute on function public.mensajes_vincular()   from public, anon, authenticated;

-- ---------- 5. Equipo del negocio (para "asignar a") ----------
create or replace function public.miembros_de(p_negocio uuid)
returns table (user_id uuid, email text, rol text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text, m.rol
  from public.miembros m
  join auth.users u on u.id = m.user_id
  where m.negocio_id = p_negocio and private.es_miembro(p_negocio)
  order by u.email;
$$;
revoke all on function public.miembros_de(uuid) from public, anon;
grant execute on function public.miembros_de(uuid) to authenticated;

-- ---------- 6. RLS de las tablas nuevas ----------
alter table public.mensajes    enable row level security;
alter table public.actividades enable row level security;

drop policy if exists "ver mensajes de mi negocio" on public.mensajes;
create policy "ver mensajes de mi negocio" on public.mensajes
  for select to authenticated using (private.es_miembro(negocio_id));

drop policy if exists "escribir mensajes del equipo" on public.mensajes;
create policy "escribir mensajes del equipo" on public.mensajes
  for insert to authenticated
  with check (autor = 'equipo' and private.es_miembro(negocio_id));

drop policy if exists "ver actividad de mi negocio" on public.actividades;
create policy "ver actividad de mi negocio" on public.actividades
  for select to authenticated using (private.es_miembro(negocio_id));

-- Desde la app solo se cargan a mano llamadas y comentarios; lo demás lo hacen los triggers
drop policy if exists "registrar actividad manual" on public.actividades;
create policy "registrar actividad manual" on public.actividades
  for insert to authenticated
  with check (
    tipo in ('llamada', 'comentario')
    and user_id = (select auth.uid())
    and private.es_miembro(negocio_id)
  );

revoke update, delete on public.mensajes    from authenticated;
revoke update, delete on public.actividades from authenticated;

-- Pequeña mejora de rendimiento en una política existente
drop policy if exists "ver mis membresias" on public.miembros;
create policy "ver mis membresias" on public.miembros
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------- 7. Columnas editables desde la app ----------
revoke update on public.contactos from authenticated;
grant  update (estado, notas, seguimiento_at, valor, moneda, motivo_perdida,
               asignado_a, origen, etiquetas)
  on public.contactos to authenticated;

-- ---------- 8. Realtime ----------
do $$
declare t text;
begin
  foreach t in array array['mensajes', 'actividades'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- 9. Datos existentes ----------
insert into public.actividades (negocio_id, contacto_id, tipo, detalle, created_at)
select c.negocio_id, c.id, 'creado', jsonb_build_object('canal', c.canal), c.created_at
from public.contactos c
where not exists (select 1 from public.actividades a where a.contacto_id = c.id and a.tipo = 'creado');

insert into public.mensajes (negocio_id, telefono, contacto_id, autor, texto, created_at)
select c.negocio_id, c.telefono, c.id, 'cliente', c.ultimo_mensaje, coalesce(c.ultima_interaccion, c.updated_at)
from public.contactos c
where c.ultimo_mensaje is not null
  and not exists (select 1 from public.mensajes m where m.contacto_id = c.id);

update public.contactos set cerrado_at = updated_at
where estado in ('Ganado', 'Perdido') and cerrado_at is null;

commit;
