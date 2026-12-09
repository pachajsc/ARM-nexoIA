# NexoIA CRM

Panel en Next.js + Supabase para ver los contactos que capta el chatbot de WhatsApp (n8n), calificados por IA.
Se instala en el celular como app (PWA) y manda notificaciones push cuando entra un contacto caliente.

```
WhatsApp → n8n (IA califica) → Supabase (contactos) → este panel (realtime)
                         └──→ /api/push/notify → push al celular
```

## 1. Supabase

1. Creá el proyecto y corré `crm_nexoia.sql` en **SQL Editor** (ya incluye todo lo de la v2).
   Si tu base es anterior a la v2, corré además `supabase/migraciones/002_crm_v2.sql`
   (agrega seguimiento, valor, asignado, etiquetas, historial de mensajes y actividad). Los dos scripts se
   pueden correr más de una vez.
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

## El panel

`/` abre directo el panel del negocio: si el usuario tiene uno solo, ese; si tiene varios, el último que usó
(cookie `negocio`) o el primero por nombre. Con varios negocios aparece un selector en la barra de arriba.

Arriba están los KPIs (contactos, calientes, seguimientos para hoy, ganado este mes, conversión), el switch de
vista y los filtros (búsqueda, temperatura, asignado, seguimiento). KPIs y filtros son los mismos en las dos vistas.

- **Tablero:** una columna por estado. Las tarjetas se arrastran entre columnas (en el celular, mantené
  apretado ~¼ s; con teclado, espacio + flechas). También se pueden mover con el botón **⋯ → Mover a…**.
  Al pasar a *Perdido* se pide el motivo (obligatorio) y al pasar a *Ganado*, el valor (opcional).
- **Grilla:** tabla ordenable con estado editable en línea, filtro por estado y "Cargar más" cada 50 filas.
  En el celular cada fila se ve como tarjeta.

La vista elegida queda en el link (`?vista=tablero|grilla`) y en el dispositivo.

La **ficha** de un contacto tiene tres pestañas: *Datos* (estado, seguimiento, valor, asignado, origen,
etiquetas y notas), *Conversación* (mensajes del cliente, en vivo) y *Actividad* (historial de cambios que
registran los triggers, más llamadas y comentarios que carga el equipo).

## Estructura

```
app/
  page.tsx                   Server: elige el negocio y carga sus contactos
  login/page.tsx             Login con email y contraseña
  api/push/notify/route.ts   Envío de push (lo llama n8n)
components/
  Panel.tsx                  Panel del negocio: estado, realtime, vista, cambios de estado
  SelectorNegocio.tsx        Nombre del negocio o selector si hay varios
  KpisPanel.tsx              KPIs
  VistaSwitch.tsx            Control segmentado Tablero | Grilla
  FiltrosContactos.tsx       Búsqueda y filtros
  Tablero.tsx                Kanban con arrastrar y soltar (@dnd-kit)
  TableroColumna.tsx         Columna de un estado
  TarjetaContacto.tsx        Tarjeta arrastrable
  MenuMoverA.tsx             Menú "⋯ Mover a…" (alternativa al arrastre)
  GrillaContactos.tsx        Tabla ordenable y paginada
  DialogoMotivo.tsx          Motivo de pérdida (obligatorio)
  DialogoValor.tsx           Valor al ganar (opcional)
  ContactoDialog.tsx         Ficha con pestañas
  FichaDatos.tsx             Pestaña Datos (edición)
  FichaConversacion.tsx      Pestaña Conversación (realtime)
  FichaActividad.tsx         Pestaña Actividad (realtime + registrar llamada/comentario)
  Toast.tsx                  Avisos no bloqueantes
  PushToggle.tsx             Activar/desactivar avisos
lib/
  contactos.ts               Filtros, KPIs, orden y textos (funciones puras)
  format.ts                  Fechas (hora de Argentina) y montos
  types.ts                   Tipos y constantes
  supabase/                  Clientes browser, server y admin
supabase/migraciones/        Migraciones incrementales (002_crm_v2.sql)
middleware.ts                Sesión y redirección a /login
public/sw.js                 Service worker (push + instalación)
```

## Multi-cliente

Cada cliente de NexoIA es una fila en `negocios`. Sus usuarios van en `miembros` y RLS hace que cada uno vea
solo lo suyo. Desde la app solo se pueden editar las columnas `estado`, `notas`, `seguimiento_at`, `valor`,
`moneda`, `motivo_perdida`, `asignado_a`, `origen` y `etiquetas` de `contactos` (grant por columna).
