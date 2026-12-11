-- 003: aplicada en Supabase el 11/12/2026 como "crear_prospectos_y_origen" (copia para el repo).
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
