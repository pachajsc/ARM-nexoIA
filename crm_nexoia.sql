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

-- v2: seguimiento, venta y gestión del equipo (con "add column" para que el script
-- también actualice una base creada con la versión anterior)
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

-- ---------- Historial de mensajes (v2) ----------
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

-- ---------- Historial de actividad (v2) ----------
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

-- ---------- Triggers de historial (v2) ----------

-- Antes de guardar: fecha de cierre y validación de asignado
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

-- Después de guardar: registra mensajes y actividad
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

-- Mensajes que inserta n8n (opcional): completa contacto_id solo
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

-- ---------- Equipo del negocio, para "asignar a" (v2) ----------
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

-- ---------- Row Level Security ----------
alter table public.negocios    enable row level security;
alter table public.miembros    enable row level security;
alter table public.contactos   enable row level security;
alter table public.push_tokens enable row level security;
alter table public.mensajes    enable row level security;
alter table public.actividades enable row level security;

drop policy if exists "ver mis negocios" on public.negocios;
create policy "ver mis negocios" on public.negocios
  for select to authenticated using (private.es_miembro(id));

drop policy if exists "ver mis membresias" on public.miembros;
create policy "ver mis membresias" on public.miembros
  for select to authenticated using (user_id = (select auth.uid()));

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

-- Columnas que la app puede editar en contactos (lo demás lo escribe el bot)
revoke update on public.contactos from authenticated;
grant  update (estado, notas, seguimiento_at, valor, moneda, motivo_perdida,
               asignado_a, origen, etiquetas)
  on public.contactos to authenticated;

-- ---------- Realtime: el panel y la ficha se actualizan solos ----------
do $$
declare t text;
begin
  foreach t in array array['contactos', 'mensajes', 'actividades'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Datos anteriores a v2 (no hace nada en una base nueva) ----------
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

-- =====================================================================
-- NexoIA · Registro automático, seguimiento y borrado de contactos
-- YA ESTÁ APLICADO en el proyecto Supabase "NexoIA" (10/12/2026).
-- Este archivo es para que el repo quede sincronizado: agregalo al final de crm_nexoia.sql.
-- =====================================================================

alter table public.contactos add column if not exists mensajes int not null default 0;
alter table public.contactos
  add column if not exists seguimiento text check (seguimiento in ('enviado','respondio','pendiente','reaparecio')),
  add column if not exists seguimiento_at timestamptz;

-- Lo llama n8n con CADA mensaje entrante, antes de la IA.
-- Crea el contacto si no existe; si existe, actualiza último mensaje, fecha, contador y estado del seguimiento.
drop function if exists public.registrar_mensaje(uuid, text, text, text, text);
create or replace function public.registrar_mensaje(
  p_negocio uuid, p_telefono text, p_nombre_perfil text, p_mensaje text, p_canal text default 'WhatsApp'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_prev text;
  v_row public.contactos;
begin
  select seguimiento into v_prev from public.contactos where negocio_id = p_negocio and telefono = p_telefono;

  insert into public.contactos (negocio_id, telefono, canal, nombre, ultimo_mensaje, ultima_interaccion, mensajes)
  values (p_negocio, p_telefono, p_canal, nullif(p_nombre_perfil, ''), p_mensaje, now(), 1)
  on conflict (negocio_id, telefono) do update set
    ultimo_mensaje = excluded.ultimo_mensaje,
    ultima_interaccion = now(),
    mensajes = public.contactos.mensajes + 1,
    nombre = coalesce(public.contactos.nombre, excluded.nombre),
    seguimiento = case
      when public.contactos.seguimiento = 'pendiente' then 'reaparecio'
      when public.contactos.seguimiento = 'enviado' then 'respondio'
      else public.contactos.seguimiento end,
    seguimiento_at = case
      when public.contactos.seguimiento in ('pendiente','enviado') then now()
      else public.contactos.seguimiento_at end
  returning * into v_row;

  return jsonb_build_object('id', v_row.id, 'reaparecio', v_prev = 'pendiente',
                            'nombre', v_row.nombre, 'interes', v_row.interes, 'resumen', v_row.resumen);
end $$;

-- A quién mandarle seguimiento (lo usa el flujo "Seguimiento-NexoIA" cada hora).
create or replace function public.contactos_para_seguimiento(p_negocio uuid)
returns table (id bigint, telefono text, nombre text, interes text)
language sql security definer set search_path = '' as $$
  select c.id, c.telefono, c.nombre, c.interes
  from public.contactos c
  where c.negocio_id = p_negocio
    and c.estado = 'Nuevo'
    and c.seguimiento is null
    and c.ultima_interaccion between now() - interval '22 hours' and now() - interval '3 hours'
    and extract(hour from now() at time zone 'America/Argentina/Buenos_Aires') between 9 and 19
  order by c.ultima_interaccion
  limit 50;
$$;

-- Pasa a "pendiente" a quien no respondió en 24 horas.
create or replace function public.marcar_pendientes(p_negocio uuid)
returns int
language sql security definer set search_path = '' as $$
  with u as (
    update public.contactos c
    set seguimiento = 'pendiente', seguimiento_at = now()
    where c.negocio_id = p_negocio
      and c.estado = 'Nuevo'
      and (c.seguimiento is null or c.seguimiento in ('enviado'))
      and c.ultima_interaccion < now() - interval '24 hours'
    returning 1
  ) select count(*)::int from u;
$$;

revoke all on function public.registrar_mensaje(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.contactos_para_seguimiento(uuid) from public, anon, authenticated;
revoke all on function public.marcar_pendientes(uuid) from public, anon, authenticated;
grant execute on function public.registrar_mensaje(uuid, text, text, text, text) to service_role;
grant execute on function public.contactos_para_seguimiento(uuid) to service_role;
grant execute on function public.marcar_pendientes(uuid) to service_role;

-- El dueño del negocio puede eliminar contactos desde el CRM.
grant delete on public.contactos to authenticated;
drop policy if exists "borrar contactos de mi negocio" on public.contactos;
create policy "borrar contactos de mi negocio" on public.contactos
  for delete to authenticated using (private.es_miembro(negocio_id));


-- =====================================================================
-- 003 y 004: prospectos y origen (ver supabase/migraciones/)
-- =====================================================================
-- Prospectos que José busca (Google Maps, etc.) y origen de cada lead
create table public.prospectos (
  id bigint generated always as identity primary key,
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  nombre text not null,
  telefono text,
  tel_clave text generated always as (nullif(right(regexp_replace(coalesce(telefono,''), '\D', '', 'g'), 10), '')) stored,
  rubro text,
  zona text,
  direccion text,
  web text,
  whatsapp_info text,
  rating numeric(2,1),
  resenas integer,
  google_place_id text,
  estado text not null default 'Pendiente'
    check (estado in ('Pendiente','Enviado','Tiene web','Respondió','Cliente','Descartado')),
  tanda text,
  fecha_contacto date,
  mensaje text,
  notas text,
  origen text not null default 'Google Maps',
  contacto_id bigint references public.contactos(id) on delete set null,
  respondio_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index prospectos_negocio_place_uk on public.prospectos (negocio_id, google_place_id) where google_place_id is not null;
create index prospectos_negocio_tel_idx on public.prospectos (negocio_id, tel_clave);
create index prospectos_contacto_idx on public.prospectos (contacto_id);

alter table public.prospectos enable row level security;
create policy "ver prospectos de mi negocio" on public.prospectos for select to authenticated using (private.es_miembro(negocio_id));
create policy "editar prospectos de mi negocio" on public.prospectos for update to authenticated using (private.es_miembro(negocio_id)) with check (private.es_miembro(negocio_id));
create policy "cargar prospectos de mi negocio" on public.prospectos for insert to authenticated with check (private.es_miembro(negocio_id));
create policy "borrar prospectos de mi negocio" on public.prospectos for delete to authenticated using (private.es_miembro(negocio_id));

-- Códigos que van en el texto precargado de cada link de WhatsApp, por ejemplo "(ig)"
create table public.origenes_link (
  id bigint generated always as identity primary key,
  negocio_id uuid not null references public.negocios(id) on delete cascade,
  codigo text not null,
  origen text not null,
  texto_link text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  unique (negocio_id, codigo)
);
alter table public.origenes_link enable row level security;
create policy "ver origenes de mi negocio" on public.origenes_link for select to authenticated using (private.es_miembro(negocio_id));
create policy "editar origenes de mi negocio" on public.origenes_link for all to authenticated using (private.es_miembro(negocio_id)) with check (private.es_miembro(negocio_id));

insert into public.origenes_link (negocio_id, codigo, origen, texto_link) values
  ('22222222-2222-2222-2222-222222222222','ig','Instagram','Hola NexoIA, los vi en Instagram (ig)'),
  ('22222222-2222-2222-2222-222222222222','web','Sitio web','Hola NexoIA, vengo de la web (web)'),
  ('22222222-2222-2222-2222-222222222222','ref','Referido','Hola NexoIA, me pasaron su contacto (ref)'),
  ('22222222-2222-2222-2222-222222222222','video','Video demo','Hola NexoIA, vi el video del bot (video)'),
  ('22222222-2222-2222-2222-222222222222','ag','Agencia','Hola NexoIA, vengo de parte de la agencia (ag)'),
  ('22222222-2222-2222-2222-222222222222','maps','Google Maps','Hola NexoIA, los encontré en Google Maps (maps)');

-- Registra de dónde vino un contacto. La llama el bot después de registrar_mensaje.
create or replace function public.registrar_origen(p_negocio uuid, p_telefono text, p_mensaje text default '')
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_c public.contactos;
  v_p public.prospectos;
  v_clave text;
  v_origen text;
  v_fuente text;
begin
  select * into v_c from public.contactos where negocio_id = p_negocio and telefono = p_telefono;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'sin_contacto');
  end if;

  v_clave := nullif(right(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), 10), '');
  select * into v_p from public.prospectos
    where negocio_id = p_negocio and tel_clave = v_clave
    order by id limit 1;

  if v_p.id is not null and v_p.contacto_id is null then
    update public.prospectos set
      contacto_id = v_c.id,
      estado = case when estado in ('Cliente','Descartado') then estado else 'Respondió' end,
      respondio_at = coalesce(respondio_at, now()),
      updated_at = now()
    where id = v_p.id;
  end if;

  if v_c.origen is not null then
    return jsonb_build_object('ok', true, 'origen', v_c.origen, 'nuevo', false, 'prospecto_id', v_p.id);
  end if;

  if v_p.id is not null then
    v_origen := v_p.origen; v_fuente := 'prospecto';
  else
    select o.origen into v_origen from public.origenes_link o
      where o.negocio_id = p_negocio and o.activo
        and position(lower('(' || o.codigo || ')') in lower(coalesce(p_mensaje, ''))) > 0
      order by length(o.codigo) desc limit 1;
    if v_origen is not null then
      v_fuente := 'link';
    elsif v_c.mensajes <= 1 then
      v_origen := 'WhatsApp directo'; v_fuente := 'sin_codigo';
    end if;
  end if;

  if v_origen is not null then
    update public.contactos set origen = v_origen where id = v_c.id;
  end if;

  return jsonb_build_object('ok', true, 'origen', v_origen, 'fuente', v_fuente, 'nuevo', v_origen is not null, 'prospecto_id', v_p.id);
end $function$;

revoke all on function public.registrar_origen(uuid, text, text) from public, anon, authenticated;
grant execute on function public.registrar_origen(uuid, text, text) to service_role;

-- 004: prospectos en el panel (etapa previa del tablero).
-- Requiere 003 (tabla prospectos, origenes_link y registrar_origen), aplicada como
-- "crear_prospectos_y_origen". Todo es aditivo: no borra ni reescribe datos.

-- 1) Realtime: el panel ve al instante cuando el bot marca a un prospecto como "Respondió".
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'prospectos'
  ) then
    alter publication supabase_realtime add table public.prospectos;
  end if;
end $$;

-- 2) "Pasar a leads" desde el panel: crea (o vincula) el contacto con el origen del prospecto.
--    Usa el mismo teléfono (formato WhatsApp 549…) para que, si después escribe al bot,
--    registrar_mensaje actualice este contacto y no cree otro.
create or replace function public.prospecto_a_lead(p_prospecto bigint)
returns bigint
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_p public.prospectos;
  v_tel text;
  v_id bigint;
begin
  select * into v_p from public.prospectos where id = p_prospecto;
  if not found or not private.es_miembro(v_p.negocio_id) then
    raise exception 'Prospecto no encontrado' using errcode = 'P0002';
  end if;
  if v_p.contacto_id is not null then
    return v_p.contacto_id;
  end if;

  v_tel := regexp_replace(coalesce(v_p.telefono, ''), '\D', '', 'g');
  if v_tel = '' then
    raise exception 'El prospecto no tiene teléfono' using errcode = '22023';
  end if;

  -- ¿Ya escribió con otro formato de número? Se busca por los últimos 10 dígitos.
  select c.id into v_id from public.contactos c
    where c.negocio_id = v_p.negocio_id
      and right(regexp_replace(c.telefono, '\D', '', 'g'), 10) = v_p.tel_clave
    order by c.id limit 1;

  if v_id is null then
    insert into public.contactos (negocio_id, telefono, canal, nombre, origen, interes)
    values (v_p.negocio_id, v_tel, 'WhatsApp', v_p.nombre, v_p.origen, v_p.rubro)
    returning id into v_id;
  else
    update public.contactos set origen = coalesce(origen, v_p.origen) where id = v_id;
  end if;

  update public.prospectos set
    contacto_id = v_id,
    estado = case when estado in ('Cliente', 'Descartado') then estado else 'Respondió' end,
    respondio_at = coalesce(respondio_at, now()),
    updated_at = now()
  where id = v_p.id;

  return v_id;
end $function$;

revoke all on function public.prospecto_a_lead(bigint) from public, anon;
grant execute on function public.prospecto_a_lead(bigint) to authenticated, service_role;
