'use client';

import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fecha } from '@/lib/format';
import type { Contacto, Mensaje } from '@/lib/types';
import { IconoMensaje } from './Iconos';

const AUTOR: Record<Mensaje['autor'], string> = { cliente: 'Cliente', bot: 'Bot', equipo: 'Equipo' };

interface Props {
  contacto: Contacto;
  supabase: SupabaseClient;
  /** La pestaña está visible: hay que bajar al último mensaje. */
  visible: boolean;
}

export default function FichaConversacion({ contacto: c, supabase, visible }: Props) {
  const [mensajes, setMensajes] = useState<Mensaje[] | null>(null);
  const [error, setError] = useState(false);
  const lista = useRef<HTMLOListElement>(null);

  // Carga inicial + Realtime de los mensajes de este contacto.
  useEffect(() => {
    let vivo = true;
    supabase
      .from('mensajes')
      .select('*')
      .eq('contacto_id', c.id)
      .order('created_at', { ascending: true })
      .limit(500)
      .then(({ data, error }) => {
        if (!vivo) return;
        setError(Boolean(error));
        setMensajes((data ?? []) as Mensaje[]);
      });

    const canal = supabase
      .channel(`mensajes-${c.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'mensajes', filter: `contacto_id=eq.${c.id}` },
        (payload) => {
          const m = payload.new as Mensaje;
          setMensajes((prev) => (prev?.some((x) => x.id === m.id) ? prev : [...(prev ?? []), m]));
        },
      )
      .subscribe();

    return () => {
      vivo = false;
      supabase.removeChannel(canal);
    };
  }, [supabase, c.id]);

  useEffect(() => {
    const el = lista.current;
    if (el && visible) el.scrollTop = el.scrollHeight;
  }, [mensajes, visible]);

  const tel = (c.telefono ?? '').replace(/\D/g, '');

  return (
    <div className="ficha-conversacion">
      {mensajes === null ? (
        <p className="hint">Cargando conversación…</p>
      ) : error ? (
        <p className="error">No se pudo cargar la conversación.</p>
      ) : mensajes.length === 0 ? (
        <p className="hint">Todavía no hay mensajes guardados.</p>
      ) : (
        <ol className="chat" ref={lista} aria-label="Conversación">
          {mensajes.map((m) => (
            <li key={m.id} className={`burbuja ${m.autor}`}>
              {m.autor !== 'cliente' && <span className="autor">{AUTOR[m.autor]}</span>}
              <span className="texto">{m.texto}</span>
              <time dateTime={m.created_at}>{fecha(m.created_at)}</time>
            </li>
          ))}
        </ol>
      )}
      <p className="hint chico">Se guardan los mensajes del cliente. Las respuestas del bot todavía no se registran.</p>
      {tel && (
        <a className="boton" href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer">
          <IconoMensaje size={18} /> Responder por WhatsApp
        </a>
      )}
    </div>
  );
}
