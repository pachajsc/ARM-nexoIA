# NexoIA CRM — contexto del proyecto

Panel CRM (PWA) de NexoIA. Muestra los contactos que capta un chatbot de WhatsApp hecho en n8n, calificados por IA.
Lo vendemos a negocios (clientes de NexoIA): cada uno ve solo sus contactos.

## Arquitectura
WhatsApp → n8n (agente IA con Gemini califica) → Supabase (tabla `contactos`) → esta app (realtime)
n8n → POST `/api/push/notify` → notificación push al celular cuando un contacto queda "caliente".

## Stack
- Next.js 15 (App Router) + React 19 + TypeScript, CSS plano en `app/globals.css` (sin Tailwind).
- Supabase: `@supabase/ssr` (clientes en `lib/supabase/`), Auth con email y contraseña, Realtime.
- Push: Web Push con VAPID (`web-push`), service worker en `public/sw.js`.
- Deploy previsto: Vercel.

## Base de datos (Supabase, proyecto "NexoIA")
Esquema en `crm_nexoia.sql`. Tablas en `public`:
- `negocios`: un registro por cliente (nombre, rubro, `wa_phone_number_id`, `email_dueno`, `config` jsonb).
- `miembros`: (negocio_id, user_id, rol). Define qué usuario ve cada negocio.
- `contactos`: lo que escribe el bot. Clave única (negocio_id, telefono). Columnas: nombre, email, interes,
  respuestas jsonb, estado ('Nuevo','Contactado','En negociación','Ganado','Perdido'), puntaje 0-100,
  temperatura ('caliente','tibio','frio'), resumen, proximo_paso, ultimo_mensaje, ultima_interaccion,
  notas, avisado_caliente.
  v2: seguimiento_at, valor numeric(12,2), moneda ('ARS' por defecto; la app ofrece ARS/USD), motivo_perdida,
  cerrado_at (lo completa el trigger `contactos_antes` al pasar a Ganado/Perdido), asignado_a (uuid de
  auth.users, tiene que ser miembro del negocio), origen, etiquetas text[].
  Seguimiento automático (`supabase_seguimiento.sql`, al final de `crm_nexoia.sql`): mensajes int (contador),
  seguimiento ('enviado','respondio','pendiente','reaparecio' o null). Ojo: las funciones de abajo también
  escriben `seguimiento_at` (= fecha del último cambio de seguimiento), la misma columna que la app usa para agendar.
- `mensajes` (v2): historial de la conversación (negocio_id, telefono, contacto_id, autor 'cliente'|'bot'|'equipo',
  texto, created_at). El trigger `contactos_historial` agrega cada `ultimo_mensaje` nuevo que guarda n8n;
  `mensajes_vincular` completa contacto_id si n8n inserta directo.
- `actividades` (v2): timeline del contacto (tipo: creado, estado, temperatura, nota, seguimiento, asignado,
  valor, llamada, comentario; detalle jsonb; user_id null = bot). Los triggers registran solos los cambios.
- `push_tokens`: suscripciones push por usuario.
- `prospectos` (003): negocios que NexoIA contacta en frío (importados de la planilla Prospectos_NexoIA).
  estado 'Pendiente','Enviado','Tiene web','Respondió','Cliente','Descartado'; `tel_clave` = últimos 10 dígitos
  del teléfono para cruzar con `contactos`; `contacto_id` = lead vinculado; `origen` (por defecto 'Google Maps').
  `registrar_origen` (service_role, la llama el bot) vincula el prospecto y completa `contactos.origen`.
  `oferta` y `mensaje_oferta` (005): qué ofrecerle según lo que le falta y el mensaje para eso.
  `prospecto_a_lead(p_prospecto)` (004, miembros) crea o vincula el lead desde el panel. Está en Realtime.
- `origenes_link` (003): códigos como "(ig)" en el texto precargado de los links → origen del lead.
- RPC `miembros_de(p_negocio)`: user_id, email y rol del equipo (para "Asignado a").
- RPC solo para service_role (n8n): `registrar_mensaje` (cada mensaje entrante, antes de la IA: crea/actualiza el
  contacto, suma `mensajes`, pendiente→reaparecio, enviado→respondio), `contactos_para_seguimiento` (flujo
  "Seguimiento-NexoIA" cada hora) y `marcar_pendientes` (sin respuesta en 24 h → pendiente).
- Migraciones incrementales en `supabase/migraciones/` (002_crm_v2.sql). `crm_nexoia.sql` tiene el esquema completo.

Seguridad (RLS):
- El acceso se controla con `private.es_miembro(negocio_id)` (función security definer en esquema `private`, no expuesto).
- Desde la app, el usuario solo puede hacer UPDATE de estas columnas de `contactos` (grant por columna):
  estado, notas, seguimiento_at, valor, moneda, motivo_perdida, asignado_a, origen, etiquetas.
  Cualquier otra da permission denied. La lista está en `COLUMNAS_EDITABLES` (lib/types.ts).
- DELETE de `contactos` permitido a miembros (policy "borrar contactos de mi negocio"): botón "Eliminar contacto" en la ficha.
- `mensajes` y `actividades`: lectura para miembros. La app solo inserta actividades `llamada` y `comentario`
  con user_id = auth.uid(); el resto lo escriben los triggers. Las dos tablas están en Realtime.
- n8n y `/api/push/notify` escriben con la secret key (`sb_secret_...`), que salta RLS.

Negocio demo: `11111111-1111-1111-1111-111111111111` ("Estética Bella (demo)").

## n8n (instancia propia en Hostinger)
- `ChatBot-NexoIA`: bot de la propia NexoIA (publicado). No tocar sin avisar.
- `CRM-WhatsApp-NexoIA`: bot demo para clientes. Guarda en Supabase con un upsert a
  `/rest/v1/contactos?on_conflict=negocio_id,telefono` (header `Prefer: resolution=merge-duplicates`).
  Usa el mismo número de WhatsApp que ChatBot-NexoIA: no pueden estar publicados los dos a la vez.
- `CRM-Plantilla-NexoIA`: versión vieja con chat web y Data Table de n8n (referencia).

## Variables de entorno (`.env.local`, nunca commitear)
NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY (publishable key), SUPABASE_SERVICE_ROLE_KEY (secret key),
NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, NOTIFY_SECRET.

## Convenciones
- UI y textos en español rioplatense (voseo). Mobile first: el uso principal es la PWA en el celular.
- Nunca usar la secret key en código de cliente ni con prefijo NEXT_PUBLIC_.
- Cambios de esquema: agregarlos también a `crm_nexoia.sql`.

## App (panel)
- `/` abre directo el panel del negocio (uno solo → ese; varios → cookie `negocio` o el primero por nombre).
- Dos solapas (`?solapa=` + localStorage, arranca en Leads): **Leads** (quienes tienen ficha) y **Prospección**
  (negocios que contactamos y todavía no tienen ficha). Lógica pura en `lib/embudo.ts` (`COLUMNAS`, `solapaDe`).
  - Leads: indicadores arriba y vistas Tablero / Grilla (`?vista=`). Tablero con Respondió, Interesado, Cliente
    y "Descartados" plegado; cada columna muestra cantidad y suma de valores.
  - Prospección: tablero Por contactar, Contactado, Respondió y "Descartados" plegado. Sin grilla por ahora.
  - Un prospecto que pasa a Interesado o Cliente, o al que se le abre la ficha, se crea como lead
    (`prospecto_a_lead`) y pasa a la solapa Leads. Un prospecto con su lead cargado no se muestra.
- No cambia la base, solo agrupa los estados que ya existen:
  - Lead: Nuevo y Contactado → Respondió; En negociación → Interesado; Ganado → Cliente; Perdido → Descartados.
    Al mover se guarda Nuevo / En negociación / Ganado / Perdido (Descartar pide motivo). Un lead no vuelve a Contactado.
  - Prospecto: Pendiente y Tiene web → Por contactar; Enviado → Contactado; Respondió → Respondió; Descartado.
- Tarjeta única (`TarjetaEmbudo`): nombre, pastilla de temperatura (y borde izquierdo del mismo color), interés
  o rubro, resumen IA, pastillas destacadas (Volvió a escribir, Seguimiento vencido / Seguir hoy, valor), origen y cuándo.
  En "Por contactar": WhatsApp, "Ya le escribí" y el primer mensaje con "Copiar" (`CopiarMensaje`).
- Cada etapa tiene su color (`.et-*` en globals.css). Celular (< 900 px): pestañas con una etapa por vez; se mueve con "⋯".
- Filtros: una sola barra por solapa, búsqueda y campos en la misma fila (en celular, campos en fila deslizable) y un solo botón "Limpiar". El campo con valor queda resaltado. En Prospección solo búsqueda y origen.
- Celular primero (≤ 640 px): Leads y Prospección como barra fija abajo (estilo app), indicadores en una fila
  que se desliza, botones de la barra solo con ícono (`components/Iconos.tsx`) y campos de 16 px para que iPhone no haga zoom.
- Íconos: SVG de línea propios en el estilo de Lucide (`components/Iconos.tsx`, sin librería). No usar emojis en la interfaz.
- Primer mensaje del prospecto (`CopiarMensaje`): botones Copiar y "Enviar por WhatsApp" (abre wa.me con el texto ya escrito; un número de 10 dígitos se completa con 549).
- Marca: ícono N (`/icons/icon-192.png`) en la barra y en el login, línea con el degradado verde → violeta.
- Modo claro / oscuro: interruptor con sol y luna en la barra (`TemaToggle`, usa el componente reutilizable `Switch`, role=switch), guardado en localStorage; el script de `lib/tema.ts`
  lo aplica antes de pintar. Los colores van como variables en `:root` y `:root[data-tema='claro']`.
- Ficha: arriba WhatsApp, "Qué pidió" (resumen IA), próximo paso, Etapa y Notas; el resto en "Más datos".
- Origen: chip en la tarjeta (`OrigenChip`), columna en la grilla y filtro "Todos los orígenes".
- Ficha (Más datos): "Mensajes: N", estado y fecha del último seguimiento automático, y "Eliminar contacto" (confirm).
  Filtro de seguimiento con "Pendientes" y "Reaparecieron".
- Realtime: los DELETE se escuchan sin filtro (Supabase no filtra DELETE) y se descartan por id.
- Lógica de filtros, KPIs y orden en `lib/contactos.ts` (funciones puras). Fechas en hora de Argentina (`lib/format.ts`).

## Pendientes
1. Probar el flujo completo: WhatsApp → n8n → Supabase → panel (incluye Conversación y Actividad).
2. Deploy en Vercel e instalar la PWA en el celular.
3. En n8n, reemplazar el aviso por Gmail (`avisar_dueno`) por un POST a `/api/push/notify`.
4. Pantalla de administración para que NexoIA cree negocios y usuarios sin SQL.
5. Registrar las respuestas del bot en `mensajes` desde n8n (autor 'bot').
6. Recordatorio push de seguimientos (`seguimiento_at`).
