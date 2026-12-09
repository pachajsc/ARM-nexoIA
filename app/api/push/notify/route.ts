import { NextResponse, type NextRequest } from 'next/server';
import webpush from 'web-push';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

/**
 * Lo llama n8n cuando un contacto queda "caliente".
 * POST /api/push/notify
 * Header: x-notify-secret: <NOTIFY_SECRET>
 * Body:   { "negocio_id": "uuid", "telefono": "5491155551234" }
 * Manda un push a todos los miembros del negocio, una sola vez por contacto.
 */
export async function POST(req: NextRequest) {
  if (!process.env.NOTIFY_SECRET || req.headers.get('x-notify-secret') !== process.env.NOTIFY_SECRET) {
    return NextResponse.json({ error: 'no autorizado' }, { status: 401 });
  }

  let body: { negocio_id?: string; telefono?: string; forzar?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }
  const { negocio_id, telefono, forzar } = body;
  if (!negocio_id || !telefono) {
    return NextResponse.json({ error: 'faltan negocio_id o telefono' }, { status: 400 });
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? 'mailto:admin@example.com',
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );

  const db = createAdminClient();

  const { data: contacto, error } = await db
    .from('contactos')
    .select('id, nombre, interes, resumen, puntaje, temperatura, avisado_caliente')
    .eq('negocio_id', negocio_id)
    .eq('telefono', telefono)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!contacto) return NextResponse.json({ error: 'contacto no encontrado' }, { status: 404 });
  if (contacto.avisado_caliente && !forzar) return NextResponse.json({ ok: true, enviado: 0, motivo: 'ya avisado' });

  const { data: miembros } = await db.from('miembros').select('user_id').eq('negocio_id', negocio_id);
  const userIds = (miembros ?? []).map((m) => m.user_id);
  if (userIds.length === 0) return NextResponse.json({ ok: true, enviado: 0, motivo: 'sin miembros' });

  const { data: tokens } = await db
    .from('push_tokens')
    .select('id, token')
    .eq('plataforma', 'web')
    .in('user_id', userIds);

  const payload = JSON.stringify({
    title: `🔥 ${contacto.nombre || 'Nuevo contacto'} · ${contacto.puntaje ?? '?'} pts`,
    body: contacto.resumen || contacto.interes || 'Hay un contacto caliente esperando respuesta.',
    url: `/?negocio=${negocio_id}`,
    tag: `contacto-${contacto.id}`,
  });

  let enviados = 0;
  const vencidos: number[] = [];
  await Promise.all(
    (tokens ?? []).map(async (t) => {
      try {
        await webpush.sendNotification(JSON.parse(t.token), payload, { TTL: 60 * 60 * 24 });
        enviados += 1;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) vencidos.push(t.id);
      }
    }),
  );

  if (vencidos.length) await db.from('push_tokens').delete().in('id', vencidos);
  if (enviados > 0) await db.from('contactos').update({ avisado_caliente: true }).eq('id', contacto.id);

  return NextResponse.json({ ok: true, enviado: enviados, vencidos: vencidos.length });
}
