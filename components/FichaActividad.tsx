'use client';

import { useEffect, useState, type ReactElement } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { autorActividad, describirActividad } from '@/lib/contactos';
import { fecha, relativo } from '@/lib/format';
import type { Actividad, Contacto, TipoActividad } from '@/lib/types';
import type { Avisar } from './Toast';
import {
  IconoDestello,
  IconoDinero,
  IconoFlecha,
  IconoMensaje,
  IconoNota,
  IconoReloj,
  IconoTelefono,
  IconoTermometro,
  IconoUsuario,
} from './Iconos';

const ICONO: Record<TipoActividad, (p: { size?: number }) => ReactElement> = {
  creado: IconoDestello,
  estado: IconoFlecha,
  temperatura: IconoTermometro,
  nota: IconoNota,
  seguimiento: IconoReloj,
  asignado: IconoUsuario,
  valor: IconoDinero,
  llamada: IconoTelefono,
  comentario: IconoMensaje,
};

function IconoActividad({ tipo }: { tipo: TipoActividad }) {
  const I = ICONO[tipo];
  return I ? <I size={16} /> : <>•</>;
}

interface Props {
  contacto: Contacto;
  supabase: SupabaseClient;
  userId: string;
  emailDe: Map<string, string>;
  avisar: Avisar;
}

export default function FichaActividad({ contacto: c, supabase, userId, emailDe, avisar }: Props) {
  const [actividades, setActividades] = useState<Actividad[] | null>(null);
  const [error, setError] = useState(false);
  const [tipo, setTipo] = useState<'llamada' | 'comentario'>('llamada');
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Se recalcula al cargar o recibir actividades, así "hace X" no queda viejo.
  const [ahora, setAhora] = useState(() => Date.now());

  const agregar = (a: Actividad) =>
    setActividades((prev) => (prev?.some((x) => x.id === a.id) ? prev : [a, ...(prev ?? [])]));

  useEffect(() => {
    let vivo = true;
    supabase
      .from('actividades')
      .select('*')
      .eq('contacto_id', c.id)
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data, error }) => {
        if (!vivo) return;
        setError(Boolean(error));
        setAhora(Date.now());
        setActividades((data ?? []) as Actividad[]);
      });

    const canal = supabase
      .channel(`actividades-${c.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'actividades', filter: `contacto_id=eq.${c.id}` },
        (payload) => {
          const a = payload.new as Actividad;
          setAhora(Date.now());
          setActividades((prev) => (prev?.some((x) => x.id === a.id) ? prev : [a, ...(prev ?? [])]));
        },
      )
      .subscribe();

    return () => {
      vivo = false;
      supabase.removeChannel(canal);
    };
  }, [supabase, c.id]);

  async function registrar(e: React.FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (tipo === 'comentario' && !t) return avisar('Escribí el comentario antes de registrarlo.', 'error');
    setEnviando(true);
    const { data, error } = await supabase
      .from('actividades')
      .insert({ negocio_id: c.negocio_id, contacto_id: c.id, tipo, detalle: t ? { texto: t } : {}, user_id: userId })
      .select()
      .single();
    setEnviando(false);
    if (error) return avisar(`No se pudo registrar: ${error.message}`, 'error');
    setTexto('');
    setAhora(Date.now());
    agregar(data as Actividad);
  }

  return (
    <div className="ficha-actividad">
      <form className="registrar" onSubmit={registrar}>
        <div className="segmentado" role="radiogroup" aria-label="Tipo de registro">
          {(['llamada', 'comentario'] as const).map((t) => (
            <label key={t} className={tipo === t ? 'activo' : undefined}>
              <input type="radio" name="tipo-actividad" value={t} checked={tipo === t} onChange={() => setTipo(t)} />
              {t === 'llamada' ? <IconoTelefono size={16} /> : <IconoMensaje size={16} />}
              {t === 'llamada' ? 'Llamada' : 'Comentario'}
            </label>
          ))}
        </div>
        <textarea
          aria-label={tipo === 'llamada' ? 'Detalle de la llamada (opcional)' : 'Comentario'}
          placeholder={tipo === 'llamada' ? '¿Qué hablaron? (opcional)' : 'Escribí un comentario…'}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <button type="submit" disabled={enviando}>
          {enviando ? 'Registrando…' : 'Registrar'}
        </button>
      </form>

      {actividades === null ? (
        <p className="hint">Cargando actividad…</p>
      ) : error ? (
        <p className="error">No se pudo cargar la actividad.</p>
      ) : actividades.length === 0 ? (
        <p className="hint">Todavía no hay actividad.</p>
      ) : (
        <ol className="timeline" aria-label="Actividad">
          {actividades.map((a) => (
            <li key={a.id} className={`t-${a.tipo}`}>
              <span className="icono" aria-hidden="true">
                <IconoActividad tipo={a.tipo} />
              </span>
              <div>
                <p>{describirActividad(a, emailDe)}</p>
                <small>
                  {autorActividad(a, emailDe)} · <time dateTime={a.created_at} title={fecha(a.created_at)}>{relativo(a.created_at, ahora)}</time>
                </small>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
