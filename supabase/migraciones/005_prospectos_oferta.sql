-- 005: oferta sugerida por prospecto según lo que le falta (web, agenda, etc.) y su mensaje.
alter table public.prospectos add column if not exists oferta text, add column if not exists mensaje_oferta text;
comment on column public.prospectos.oferta is 'Oferta sugerida según lo que le falta (revisión 16/12/2026)';
comment on column public.prospectos.mensaje_oferta is 'Mensaje sugerido para esa oferta (no enviado)';
