'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createClient } from '@/lib/supabase/client';
import { IconoCampana, IconoCampanaApagada, IconoCelular } from './Iconos';

type Estado = 'cargando' | 'no-soportado' | 'instalar' | 'off' | 'on' | 'bloqueado';

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

function esIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}
function esStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export default function PushToggle() {
  const [estado, setEstado] = useState<Estado>('cargando');

  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        // En iPhone, el push solo existe con la app instalada en la pantalla de inicio.
        setEstado(esIOS() && !esStandalone() ? 'instalar' : 'no-soportado');
        return;
      }
      if (Notification.permission === 'denied') return setEstado('bloqueado');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setEstado(sub ? 'on' : 'off');
    })().catch(() => setEstado('no-soportado'));
  }, []);

  async function activar() {
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== 'granted') return setEstado('bloqueado');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
      });
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { error } = await supabase
        .from('push_tokens')
        .upsert({ user_id: user.id, token: JSON.stringify(sub.toJSON()), plataforma: 'web' }, { onConflict: 'token' });
      if (error) throw error;
      setEstado('on');
    } catch {
      alert('No se pudieron activar las notificaciones.');
    }
  }

  async function desactivar() {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const supabase = createClient();
      await supabase.from('push_tokens').delete().eq('token', JSON.stringify(sub.toJSON()));
      await sub.unsubscribe();
    }
    setEstado('off');
  }

  if (estado === 'cargando' || estado === 'no-soportado') return null;
  if (estado === 'instalar')
    return (
      <AvisoInfo
        icono={<IconoCelular />}
        texto="Instalá la app para recibir avisos"
        detalle="En iPhone: tocá Compartir y después Agregar a inicio. Abrí la app desde ese ícono y activá los avisos."
      />
    );
  if (estado === 'bloqueado')
    return (
      <AvisoInfo
        icono={<IconoCampanaApagada />}
        texto="Avisos bloqueados"
        detalle="El navegador tiene bloqueadas las notificaciones de este sitio. Se habilitan desde los ajustes del navegador."
      />
    );
  return estado === 'on' ? (
    <button className="sec boton-icono" onClick={desactivar} aria-label="Avisos activos: tocá para apagarlos">
      <IconoCampana />
      <span className="boton-texto">Avisos activos</span>
    </button>
  ) : (
    <button className="boton-icono" onClick={activar} aria-label="Activar avisos">
      <IconoCampana />
      <span className="boton-texto">Activar avisos</span>
    </button>
  );
}

/** Aviso compacto: en la computadora muestra el texto; en el celular, solo el ícono y el detalle al tocarlo. */
function AvisoInfo({ icono, texto, detalle }: { icono: ReactNode; texto: string; detalle: string }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <span className="aviso-info">
      <button
        type="button"
        className="sec boton-icono aviso-info-boton"
        aria-expanded={abierto}
        aria-label={texto}
        onClick={() => setAbierto((a) => !a)}
      >
        {icono}
        <span className="boton-texto">{texto}</span>
      </button>
      {abierto && (
        <span className="aviso-info-detalle" role="status">
          <b>{texto}</b>
          {detalle}
        </span>
      )}
    </span>
  );
}
