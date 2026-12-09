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
- `push_tokens`: suscripciones push por usuario.

Seguridad (RLS):
- El acceso se controla con `private.es_miembro(negocio_id)` (función security definer en esquema `private`, no expuesto).
- Desde la app, el usuario solo puede hacer UPDATE de `estado` y `notas` en `contactos` (grant por columna).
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

## Pendientes
1. Probar el flujo completo: WhatsApp → n8n → Supabase → panel.
2. Deploy en Vercel e instalar la PWA en el celular.
3. En n8n, reemplazar el aviso por Gmail (`avisar_dueno`) por un POST a `/api/push/notify`.
4. Pantalla de administración para que NexoIA cree negocios y usuarios sin SQL.
