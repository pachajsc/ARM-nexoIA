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
