'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  FILTROS_INICIALES,
  calcularKpis,
  filtrarContactos,
  normalizarContacto,
  soloEditables,
  type Filtros,
} from '@/lib/contactos';
import type { CambiosContacto, Contacto, Estado, Miembro, Negocio, Vista } from '@/lib/types';
import ContactoDialog from './ContactoDialog';
import DialogoMotivo from './DialogoMotivo';
import DialogoValor from './DialogoValor';
import FiltrosContactos from './FiltrosContactos';
import GrillaContactos from './GrillaContactos';
import KpisPanel from './KpisPanel';
import PushToggle from './PushToggle';
import SalirButton from './SalirButton';
import SelectorNegocio from './SelectorNegocio';
import Tablero from './Tablero';
import Toast, { useToasts } from './Toast';
import VistaSwitch from './VistaSwitch';

interface Props {
  negocio: Negocio;
  negocios: Negocio[];
  contactosIniciales: Contacto[];
  email: string;
  userId: string;
  vistaInicial: Vista | null;
  /** Hora del render en el servidor: la primera pintada del cliente usa la misma. */
  ahoraInicial: number;
}

type Cierre = { contacto: Contacto; estado: 'Ganado' | 'Perdido' };

const CLAVE_VISTA = 'nexoia-crm:vista';

function urlConVista(vista: Vista) {
  const url = new URL(window.location.href);
  url.searchParams.set('vista', vista);
  return url.toString();
}

export default function Panel({ negocio, negocios, contactosIniciales, email, userId, vistaInicial, ahoraInicial }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [contactos, setContactos] = useState<Contacto[]>(contactosIniciales);
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_INICIALES);
  const [vista, setVista] = useState<Vista>(vistaInicial ?? 'tablero');
  const [abiertoId, setAbiertoId] = useState<number | null>(null);
  const [cierre, setCierre] = useState<Cierre | null>(null);
  const [recientes, setRecientes] = useState<Set<number>>(new Set());
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [ahora, setAhora] = useState(ahoraInicial);
  const { toasts, avisar, cerrar } = useToasts();

  const contactosRef = useRef(contactos);
  contactosRef.current = contactos;

  useEffect(() => setContactos(contactosIniciales), [contactosIniciales]);

  // Reloj del panel: actualiza vencidos y "hace X" cada minuto.
  useEffect(() => {
    setAhora(Date.now());
    const t = setInterval(() => setAhora(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Último negocio usado: lo lee el servidor para abrirlo directo la próxima vez.
  useEffect(() => {
    document.cookie = `negocio=${negocio.id}; path=/; max-age=31536000; samesite=lax`;
  }, [negocio.id]);

  // Vista: el link (?vista=) manda; si no viene, la última elegida en este dispositivo.
  useEffect(() => {
    let v = vistaInicial;
    if (!v) {
      try {
        const guardada = localStorage.getItem(CLAVE_VISTA);
        if (guardada === 'tablero' || guardada === 'grilla') v = guardada;
      } catch {
        // localStorage puede no estar disponible (modo privado, permisos)
      }
    }
    if (v) {
      setVista(v);
      window.history.replaceState(null, '', urlConVista(v));
    }
  }, [vistaInicial]);

  function cambiarVista(v: Vista) {
    setVista(v);
    try {
      localStorage.setItem(CLAVE_VISTA, v);
    } catch {
      // sin localStorage igual queda en el link
    }
    window.history.replaceState(null, '', urlConVista(v));
  }

  // Equipo del negocio, para "Asignado a" y para mostrar nombres.
  useEffect(() => {
    supabase.rpc('miembros_de', { p_negocio: negocio.id }).then(({ data, error }) => {
      if (!error && data) setMiembros(data as Miembro[]);
    });
  }, [supabase, negocio.id]);
  const emailDe = useMemo(() => new Map(miembros.map((m) => [m.user_id, m.email])), [miembros]);

  // Realtime: cualquier alta o cambio que haga el bot aparece al instante.
  useEffect(() => {
    const canal = supabase
      .channel(`contactos-${negocio.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'contactos', filter: `negocio_id=eq.${negocio.id}` },
        (payload) => {
          if (payload.eventType === 'DELETE') return; // lo maneja el listener de abajo
          const nuevo = normalizarContacto(payload.new as Contacto);
          setContactos((prev) => [nuevo, ...prev.filter((c) => c.id !== nuevo.id)]);
          if (payload.eventType === 'INSERT') {
            setRecientes((prev) => new Set(prev).add(nuevo.id));
            setTimeout(() => {
              setRecientes((prev) => {
                const s = new Set(prev);
                s.delete(nuevo.id);
                return s;
              });
            }, 6000);
          }
        },
      )
      // Supabase Realtime no aplica filtros a los DELETE (y con replica identity default
      // `old` trae solo el id), así que se escuchan sin filtro y se descarta por id.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'contactos' }, (payload) => {
        const id = (payload.old as Partial<Contacto>).id;
        if (id == null) return;
        setContactos((prev) => (prev.some((c) => c.id === id) ? prev.filter((c) => c.id !== id) : prev));
        setAbiertoId((abierto) => (abierto === id ? null : abierto));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [supabase, negocio.id]);

  /** Update optimista, solo con columnas permitidas. Si Supabase falla, se revierte. */
  const actualizar = useCallback(
    async (id: number, cambios: CambiosContacto, ok?: string) => {
      const limpio = soloEditables(cambios);
      const claves = Object.keys(limpio) as (keyof CambiosContacto)[];
      if (claves.length === 0) {
        if (ok) avisar('No hay cambios para guardar.');
        return true;
      }
      const anterior = contactosRef.current.find((c) => c.id === id);
      setContactos((prev) => prev.map((c) => (c.id === id ? { ...c, ...limpio } : c)));

      const { error } = await supabase.from('contactos').update(limpio).eq('id', id);
      if (error) {
        if (anterior) {
          const revertir = Object.fromEntries(claves.map((k) => [k, anterior[k]]));
          setContactos((prev) => prev.map((c) => (c.id === id ? { ...c, ...revertir } : c)));
        }
        avisar(`No se pudo guardar: ${error.message}`, 'error');
        return false;
      }
      if (ok) avisar(ok);
      return true;
    },
    [supabase, avisar],
  );

  /** Borra el contacto (RLS: solo miembros del negocio). Si sale bien, lo saca del estado y cierra la ficha. */
  const eliminar = useCallback(
    async (c: Contacto) => {
      const { data, error } = await supabase.from('contactos').delete().eq('id', c.id).select('id');
      if (error || !data?.length) {
        avisar(`No se pudo eliminar: ${error?.message ?? 'sin permiso o ya no existe'}`, 'error');
        return false;
      }
      setContactos((prev) => prev.filter((x) => x.id !== c.id));
      setAbiertoId(null);
      avisar(`${c.nombre || 'Contacto'} eliminado`);
      return true;
    },
    [supabase, avisar],
  );

  /** Cambio de estado desde el tablero, el menú "Mover a…" o la grilla. */
  const pedirEstado = useCallback(
    (c: Contacto, estado: Estado) => {
      if (c.estado === estado) return;
      if (estado === 'Perdido' || estado === 'Ganado') {
        setCierre({ contacto: c, estado });
        return;
      }
      void actualizar(c.id, { estado }, `${c.nombre || 'Contacto'} → ${estado}`);
    },
    [actualizar],
  );

  const base = useMemo(
    () => filtrarContactos(contactos, filtros, userId, ahora),
    [contactos, filtros, userId, ahora],
  );
  const kpis = useMemo(() => calcularKpis(base, ahora), [base, ahora]);
  const paraGrilla = useMemo(
    () => (filtros.estado ? base.filter((c) => c.estado === filtros.estado) : base),
    [base, filtros.estado],
  );

  const abierto = abiertoId == null ? null : contactos.find((c) => c.id === abiertoId) ?? null;
  const abrir = useCallback((c: Contacto) => setAbiertoId(c.id), []);
  const nombreCierre = cierre?.contacto.nombre || 'el contacto';

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-titulo">
          <small className="logo">
            Nexo<span className="grad">IA</span> CRM
          </small>
          <SelectorNegocio negocios={negocios} actual={negocio} vista={vista} />
        </div>
        <div className="topbar-actions">
          <PushToggle />
          <SalirButton email={email} />
        </div>
      </header>

      <KpisPanel kpis={kpis} />

      <div className="barra-vista">
        <VistaSwitch vista={vista} onChange={cambiarVista} />
      </div>

      <FiltrosContactos
        filtros={filtros}
        onChange={setFiltros}
        miembros={miembros}
        userId={userId}
        conEstado={vista === 'grilla'}
      />

      {vista === 'tablero' ? (
        <Tablero
          contactos={base}
          ahora={ahora}
          recientes={recientes}
          emailDe={emailDe}
          onAbrir={abrir}
          onMover={pedirEstado}
        />
      ) : (
        <GrillaContactos
          contactos={paraGrilla}
          ahora={ahora}
          emailDe={emailDe}
          onAbrir={abrir}
          onCambiarEstado={pedirEstado}
        />
      )}

      {abierto && (
        <ContactoDialog
          key={abierto.id}
          contacto={abierto}
          supabase={supabase}
          userId={userId}
          miembros={miembros}
          emailDe={emailDe}
          avisar={avisar}
          onClose={() => setAbiertoId(null)}
          onGuardar={(cambios) => actualizar(abierto.id, cambios, 'Cambios guardados')}
          onEliminar={() => eliminar(abierto)}
        />
      )}

      {cierre?.estado === 'Perdido' && (
        <DialogoMotivo
          nombre={nombreCierre}
          onCancelar={() => setCierre(null)}
          onConfirmar={(motivo) => {
            const { contacto } = cierre;
            setCierre(null);
            void actualizar(
              contacto.id,
              { estado: 'Perdido', motivo_perdida: motivo },
              `${contacto.nombre || 'Contacto'} → Perdido`,
            );
          }}
        />
      )}
      {cierre?.estado === 'Ganado' && (
        <DialogoValor
          nombre={nombreCierre}
          monedaInicial={cierre.contacto.moneda}
          onCancelar={() => setCierre(null)}
          onConfirmar={(valor, moneda) => {
            const { contacto } = cierre;
            setCierre(null);
            void actualizar(
              contacto.id,
              valor == null ? { estado: 'Ganado' } : { estado: 'Ganado', valor, moneda },
              `${contacto.nombre || 'Contacto'} → Ganado 🎉`,
            );
          }}
        />
      )}

      <Toast toasts={toasts} onCerrar={cerrar} />
    </div>
  );
}
