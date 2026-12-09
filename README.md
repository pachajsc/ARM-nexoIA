# NexoIA CRM

Panel en Next.js + Supabase para ver los contactos que capta el chatbot de WhatsApp (n8n), calificados por IA.
Se instala en el celular como app (PWA) y manda notificaciones push cuando entra un contacto caliente.

```
WhatsApp → n8n (IA califica) → Supabase (contactos) → este panel (realtime)
                         └──→ /api/push/notify → push al celular
```

## 1. Supabase

1. Creá el proyecto y corré `crm_nexoia.sql` en **SQL Editor**.
2. **Authentication → Users → Add user**: creá tu usuario (email + contraseña).
3. Vinculalo al negocio demo:
   ```sql
   insert into public.miembros (negocio_id, user_id)
   values ('11111111-1111-1111-1111-111111111111', '<TU_USER_ID>');
   ```

## 2. Variables de entorno

Copiá `.env.example` a `.env.local` y completá:

| Variable | De dónde sale |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | mismo lugar (solo servidor, nunca al cliente) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | `npm run vapid` |
| `NOTIFY_SECRET` | un texto largo y random; lo usa n8n |

## 3. Correr y publicar

```bash
npm install
npm run dev        # http://localhost:3000
```

Deploy en Vercel: importá el repo y cargá las mismas variables. Las notificaciones push necesitan HTTPS (Vercel ya lo da).

## 4. Instalar en el celular

- **Android (Chrome):** abrí la URL → menú → *Instalar app* → en la app tocá **🔔 Activar avisos**.
- **iPhone (Safari, iOS 16.4+):** Compartir → *Agregar a inicio* → abrí la app desde el ícono → **🔔 Activar avisos**.
  En iPhone el push solo funciona con la app instalada.

## 5. Conectar n8n (aviso de contacto caliente)

En el flujo **CRM-WhatsApp-NexoIA**, reemplazá la herramienta `avisar_dueno` (Gmail) por un **HTTP Request Tool**:

- **Method:** `POST`
- **URL:** `https://TU-APP.vercel.app/api/push/notify`
- **Header:** `x-notify-secret` = tu `NOTIFY_SECRET` (mejor como credencial *Header Auth*)
- **Body (JSON):**
  ```json
  {
    "negocio_id": "{{ $('Configuración del negocio').item.json.negocio_id }}",
    "telefono": "{{ $('WhatsApp Trigger').item.json.messages[0].from }}"
  }
  ```

La API busca el contacto, avisa a todos los miembros del negocio y marca `avisado_caliente`, así no se repite.
Con `"forzar": true` en el body se reenvía igual.

## Estructura

```
app/
  page.tsx                 Panel (server): negocios del usuario + contactos
  login/page.tsx           Login con email y contraseña
  api/push/notify/route.ts Envío de push (lo llama n8n)
components/
  Grilla.tsx               Grilla de prospectos (negocios) con buscador: vista inicial
  Panel.tsx                Panel de un negocio: tablero por estado, KPIs, filtros, realtime
  ContactoDialog.tsx       Ficha: respuestas, resumen IA, estado y notas
  PushToggle.tsx           Activar/desactivar avisos
lib/supabase/              Clientes browser, server y admin
middleware.ts              Sesión y redirección a /login
public/sw.js               Service worker (push + instalación)
```

## Multi-cliente

Cada cliente de NexoIA es una fila en `negocios`. Sus usuarios van en `miembros` y RLS hace que cada uno vea
solo lo suyo. La pantalla inicial lista los negocios del usuario; al entrar en uno se ve su panel.
