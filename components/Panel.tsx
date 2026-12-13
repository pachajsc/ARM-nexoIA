'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { createClient } from '@/lib/supabase/client';
import {
  FILTROS_INICIALES,
  calcularKpis,
  filtrarContactos,
  normalizarContacto,
  soloEditables,
  type Filtros,
} from '@/lib/contactos';
import { cambiosPorEtapa } from '@/lib/prospectos';
import {
  AYUDA,
  COLUMNAS,
  armarItems,
  coincide,
  estadoParaLugar,
  estadoProspectoPara,
  idLead,
  idProspecto,
  lugarDeContacto,
  solapaDe,
  type Item,
  type Lugar,
  type Solapa,
} from '@/lib/embudo';
import { hoyISO } from '@/lib/format';
import {
  type CambiosContacto,
  type Contacto,
  type EstadoProspecto,
  type Miembro,
  type Negocio,
  type Prospecto,
  type Vista,
} from '@/lib/types';
import ContactoDialog from './ContactoDialog';
import DialogoMotivo from './DialogoMotivo';
import Embudo from './Embudo';
import FiltrosContactos from './FiltrosContactos';
import GrillaContactos from './GrillaContactos';
import { IconoLeads, IconoProspeccion } from './Iconos';
import KpisPanel from './KpisPanel';
import PushToggle from './PushToggle';
import SalirButton from './SalirButton';
import SelectorNegocio from './SelectorNegocio';
import TemaToggle from './TemaToggle';
import Toast, { useToasts } from './Toast';
import VistaSwitch from './VistaSwitch';

interface Props {
  negocio: Negocio;
  negocios: Negocio[];
  contactosIniciales: Contacto[];
  /** Negocios que contactamos nosotros (etapa previa del tablero). */
  prospectosIniciales: Prospecto[];
  email: string;
  userId: string;
  vistaInicial: Vista | null;
  /** Hora del render en el servidor: la primera pintada del cliente usa la misma. */
  ahoraInicial: number;
}

/** Descartar un lead pide el motivo antes de guardar. */
type Cierre = { contacto: Contacto };

const CLAVE_VISTA = 'nexoia-crm:vista';
const CLAVE_SOLAPA = 'nexoia-crm:solapa';

function urlConVista(vista: Vista) {
  const url = new URL(window.location.href);
  url.searchParams.set('vista', vista);
  return url.toString();
}

export default function Panel({
  negocio,
  negocios,
  contactosIniciales,
  prospectosIniciales,
  email,
  userId,
  vistaInicial,
  ahoraInicial,
}: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [contactos, setContactos] = useState<Contacto[]>(contactosIniciales);
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_INICIALES);
  const [vista, setVista] = useState<Vista>(vistaInicial ?? 'tablero');
  const [solapa, setSolapa] = useState<Solapa>('leads');
  const [abiertoId, setAbiertoId] = useState<number | null>(null);
  const [cierre, setCierre] = useState<Cierre | null>(null);
  const [recientes, setRecientes] = useState<Set<number>>(new Set());
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [ahora, setAhora] = useState(ahoraInicial);
  const [prospectos, setProspectos] = useState<Prospecto[]>(prospectosIniciales);
  const [pasando, setPasando] = useState<Set<number>>(new Set());
  const { toasts, avisar, cerrar } = useToasts();

  const contactosRef = useRef(contactos);
  contactosRef.current = contactos;

  useEffect(() => setContactos(contactosIniciales), [contactosIniciales]);
  useEffect(() => setProspectos(prospectosIniciales), [prospectosIniciales]);

  const prospectosRef = useRef(prospectos);
  prospectosRef.current = prospectos;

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

  // Solapa: el link (?solapa=) manda; si no, la última elegida en este dispositivo. Arranca en Leads.
  useEffect(() => {
    const url = new URL(window.location.href).searchParams.get('solapa');
    let s: string | null = url;
    if (s !== 'leads' && s !== 'prospeccion') {
      try {
        s = localStorage.getItem(CLAVE_SOLAPA);
      } catch {
        s = null;
      }
    }
    if (s === 'leads' || s === 'prospeccion') setSolapa(s);
  }, []);

  function cambiarSolapa(s: Solapa) {
    setSolapa(s);
    try {
      localStorage.setItem(CLAVE_SOLAPA, s);
    } catch {
      // sin localStorage igual queda en el link
    }
    const url = new URL(window.location.href);
    url.searchParams.set('solapa', s);
    window.history.replaceState(null, '', url.toString());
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

  // Realtime de prospectos: cuando el bot detecta que un prospecto respondió, pasa solo a "Respondió".
  useEffect(() => {
    const canal = supabase
      .channel(`prospectos-${negocio.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'prospectos', filter: `negocio_id=eq.${negocio.id}` },
        (payload) => {
          if (payload.eventType === 'DELETE') return;
          const nuevo = payload.new as Prospecto;
          setProspectos((prev) =>
            prev.some((p) => p.id === nuevo.id)
              ? prev.map((p) => (p.id === nuevo.id ? { ...p, ...nuevo } : p))
              : [...prev, nuevo],
          );
        },
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'prospectos' }, (payload) => {
        const id = (payload.old as Partial<Prospecto>).id;
        if (id == null) return;
        setProspectos((prev) => (prev.some((p) => p.id === id) ? prev.filter((p) => p.id !== id) : prev));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [supabase, negocio.id]);

  /** Cambia el estado de un prospecto. Optimista: si Supabase falla, se revierte. */
  const moverProspecto = useCallback(
    async (p: Prospecto, estado: EstadoProspecto, destino: Lugar) => {
      if (estado === p.estado) return;
      const hoy = hoyISO();
      const cambios = { ...cambiosPorEtapa(p, estado, hoy), updated_at: new Date().toISOString() };
      const anterior = prospectosRef.current.find((x) => x.id === p.id);
      setProspectos((prev) => prev.map((x) => (x.id === p.id ? { ...x, ...cambios } : x)));

      const { error } = await supabase.from('prospectos').update(cambios).eq('id', p.id);
      if (error) {
        if (anterior) setProspectos((prev) => prev.map((x) => (x.id === p.id ? anterior : x)));
        avisar(`No se pudo mover: ${error.message}`, 'error');
        return;
      }
      avisar(destino === 'Descartado' ? `${p.nombre} descartado` : `${p.nombre} → ${destino}`);
    },
    [supabase, avisar],
  );

  /** Crea (o vincula) la ficha del prospecto, con su origen. Devuelve el id del lead o null si falló. */
  const pasarALead = useCallback(
    async (p: Prospecto): Promise<number | null> => {
      setPasando((prev) => new Set(prev).add(p.id));
      const { data, error } = await supabase.rpc('prospecto_a_lead', { p_prospecto: p.id });
      setPasando((prev) => {
        const s = new Set(prev);
        s.delete(p.id);
        return s;
      });
      if (error || data == null) {
        avisar(`No se pudo crear la ficha: ${error?.message ?? 'sin respuesta'}`, 'error');
        return null;
      }
      const contactoId = Number(data);
      setProspectos((prev) =>
        prev.map((x) =>
          x.id === p.id
            ? { ...x, contacto_id: contactoId, estado: 'Respondió', respondio_at: x.respondio_at ?? new Date().toISOString() }
            : x,
        ),
      );
      // Realtime suele traerlo solo; por las dudas se lee el contacto.
      const { data: fila } = await supabase.from('contactos').select('*').eq('id', contactoId).maybeSingle();
      if (fila) {
        const nuevo = normalizarContacto(fila as Contacto);
        setContactos((prev) => [nuevo, ...prev.filter((c) => c.id !== nuevo.id)]);
      }
      return contactoId;
    },
    [supabase, avisar],
  );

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

  /** Mueve un lead a otra etapa (tablero, menú "Mover a…" o grilla). Descartar pide el motivo. */
  const moverLead = useCallback(
    (c: Contacto, destino: Lugar) => {
      if (lugarDeContacto(c) === destino) return;
      const estado = estadoParaLugar(destino);
      const nombre = c.nombre || 'Contacto';
      if (!estado) {
        avisar(`${nombre} ya te escribió: queda en Respondió o más adelante.`);
        return;
      }
      if (estado === 'Perdido') {
        setCierre({ contacto: c });
        return;
      }
      void actualizar(c.id, { estado }, `${nombre} → ${destino}${destino === 'Cliente' ? ' 🎉' : ''}`);
    },
    [actualizar, avisar],
  );

  /** Mover cualquier tarjeta del tablero. Un prospecto que pasa a Interesado o Cliente se convierte en lead. */
  const moverItem = useCallback(
    async (i: Item, destino: Lugar) => {
      if (i.lugar === destino) return;
      if (i.tipo === 'lead') return moverLead(i.c, destino);
      const p = i.p;
      if (destino === 'Interesado' || destino === 'Cliente') {
        const id = await pasarALead(p);
        const estado = estadoParaLugar(destino);
        if (id != null && estado) {
          await actualizar(id, { estado }, `${p.nombre} pasó a Leads: ${destino}${destino === 'Cliente' ? ' 🎉' : ''}`);
        }
        return;
      }
      const estado = estadoProspectoPara(destino, p.estado);
      if (estado) await moverProspecto(p, estado, destino);
    },
    [moverLead, pasarALead, actualizar, moverProspecto],
  );

  /** Tocar una tarjeta: abre la ficha. Un prospecto que ya respondió la crea en el momento. */
  const abrirItem = useCallback(
    async (i: Item) => {
      if (i.tipo === 'lead') return setAbiertoId(i.c.id);
      const p = i.p;
      if (p.contacto_id == null && (i.lugar === 'Por contactar' || i.lugar === 'Contactado')) {
        avisar(`${p.nombre} todavía no tiene ficha: se crea cuando responde.`);
        return;
      }
      const yaEraLead = p.contacto_id != null;
      const id = await pasarALead(p);
      if (id == null) return;
      setAbiertoId(id);
      if (!yaEraLead) avisar(`${p.nombre} pasó a Leads`);
    },
    [pasarALead, avisar],
  );

  const base = useMemo(
    () => filtrarContactos(contactos, filtros, userId, ahora),
    [contactos, filtros, userId, ahora],
  );
  const origenes = useMemo(
    () =>
      [
        ...new Set(
          [...contactos.map((c) => c.origen), ...prospectos.map((p) => p.origen)]
            .map((o) => o?.trim())
            .filter((o): o is string => Boolean(o)),
        ),
      ].sort(),
    [contactos, prospectos],
  );
  const kpis = useMemo(() => calcularKpis(base, ahora), [base, ahora]);
  const paraGrilla = useMemo(
    () => (filtros.estado ? base.filter((c) => c.estado === filtros.estado) : base),
    [base, filtros.estado],
  );

  // Tarjetas de las dos solapas. Los filtros que solo tienen sentido en un lead
  // (temperatura, seguimiento, asignado) no tocan a Prospección.
  const { itemsLeads, itemsProspeccion } = useMemo(() => {
    const soloLeads = Boolean(filtros.temperatura || filtros.seguimiento || filtros.asignado);
    const visiblesP = prospectos.filter((p) => {
      if (filtros.origen === 'sin') return !p.origen?.trim();
      return !filtros.origen || p.origen?.trim() === filtros.origen;
    });
    // Los prospectos ya vinculados a un lead se esconden solo si el lead existe en la lista completa.
    const todos = armarItems(contactos, visiblesP);
    const enBase = new Set(base.map((c) => c.id));
    const visibles = todos.filter((i) => (i.tipo === 'lead' ? enBase.has(i.c.id) : coincide(i, filtros.busqueda)));
    return {
      itemsLeads: visibles.filter((i) => solapaDe(i) === 'leads' && (i.tipo === 'lead' || !soloLeads)),
      itemsProspeccion: visibles.filter((i) => solapaDe(i) === 'prospeccion'),
    };
  }, [contactos, prospectos, base, filtros]);

  const cuentaLeads = itemsLeads.filter((i) => i.lugar !== 'Descartado').length;
  const cuentaProspeccion = itemsProspeccion.filter((i) => i.lugar !== 'Descartado').length;
  const respondieron = itemsProspeccion.filter((i) => i.lugar === 'Respondió').length;

  const recientesIds = useMemo(() => new Set([...recientes].map(idLead)), [recientes]);
  const ocupados = useMemo(() => new Set([...pasando].map(idProspecto)), [pasando]);

  const abierto = abiertoId == null ? null : contactos.find((c) => c.id === abiertoId) ?? null;
  const abrir = useCallback((c: Contacto) => setAbiertoId(c.id), []);
  const nombreCierre = cierre?.contacto.nombre || 'el contacto';

  return (
    <div className="app">
      <header className="topbar">
        <Image className="marca" src="/icons/icon-192.png" alt="" width={36} height={36} priority />
        <div className="topbar-titulo">
          <small className="logo">
            Nexo<span className="grad">IA</span> CRM
          </small>
          <SelectorNegocio negocios={negocios} actual={negocio} vista={vista} />
        </div>
        <div className="topbar-actions">
          <TemaToggle />
          <PushToggle />
          <SalirButton email={email} />
        </div>
      </header>

      <nav className="solapas" role="tablist" aria-label="Secciones">
        <button
          type="button"
          role="tab"
          id="solapa-leads"
          aria-selected={solapa === 'leads'}
          aria-controls="panel-solapa"
          className={solapa === 'leads' ? 'activa' : undefined}
          onClick={() => cambiarSolapa('leads')}
        >
          <IconoLeads className="solapa-icono" />
          <span className="solapa-nombre">Leads</span>
          <span className="solapa-cuenta">{cuentaLeads}</span>
        </button>
        <button
          type="button"
          role="tab"
          id="solapa-prospeccion"
          aria-selected={solapa === 'prospeccion'}
          aria-controls="panel-solapa"
          className={solapa === 'prospeccion' ? 'activa' : undefined}
          onClick={() => cambiarSolapa('prospeccion')}
        >
          <IconoProspeccion className="solapa-icono" />
          <span className="solapa-nombre">Prospección</span>
          <span className="solapa-cuenta">{cuentaProspeccion}</span>
          {respondieron > 0 && (
            <span className="solapa-aviso" title="Prospectos que contestaron y esperan que abras su ficha">
              {respondieron}
              <span className="solapa-aviso-texto"> {respondieron === 1 ? 'respondió' : 'respondieron'}</span>
            </span>
          )}
        </button>
      </nav>

      <div id="panel-solapa" role="tabpanel" aria-labelledby={`solapa-${solapa}`}>
        {solapa === 'leads' && (
          <>
            <KpisPanel kpis={kpis} />
            <div className="barra-vista">
              <VistaSwitch vista={vista} onChange={cambiarVista} />
            </div>
          </>
        )}

        <FiltrosContactos
          key={solapa}
          filtros={filtros}
          onChange={setFiltros}
          miembros={miembros}
          origenes={origenes}
          userId={userId}
          conEstado={false}
          soloProspectos={solapa === 'prospeccion'}
        />

        {solapa === 'prospeccion' ? (
          <Embudo
            key="prospeccion"
            id="prospeccion"
            items={itemsProspeccion}
            columnas={COLUMNAS.prospeccion}
            ayuda={AYUDA.prospeccion}
            inicialMovil={respondieron > 0 ? 'Respondió' : 'Por contactar'}
            ayudaDescartados="Negocios que dijeron que no o no eran para vos"
            ahora={ahora}
            recientes={recientesIds}
            ocupados={ocupados}
            onAbrir={(i) => void abrirItem(i)}
            onMover={(i, d) => void moverItem(i, d)}
          />
        ) : vista === 'tablero' ? (
          <Embudo
            key="leads"
            id="leads"
            items={itemsLeads}
            columnas={COLUMNAS.leads}
            ayuda={AYUDA.leads}
            inicialMovil="Respondió"
            ayudaDescartados="Dijeron que no o dejaron de contestar"
            ahora={ahora}
            recientes={recientesIds}
            ocupados={ocupados}
            onAbrir={(i) => void abrirItem(i)}
            onMover={(i, d) => void moverItem(i, d)}
          />
        ) : (
          <GrillaContactos
            contactos={paraGrilla}
            ahora={ahora}
            emailDe={emailDe}
            onAbrir={abrir}
            onCambiarEtapa={moverLead}
          />
        )}
      </div>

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

      {cierre && (
        <DialogoMotivo
          nombre={nombreCierre}
          onCancelar={() => setCierre(null)}
          onConfirmar={(motivo) => {
            const { contacto } = cierre;
            setCierre(null);
            void actualizar(
              contacto.id,
              { estado: 'Perdido', motivo_perdida: motivo },
              `${contacto.nombre || 'Contacto'} descartado`,
            );
          }}
        />
      )}
      <Toast toasts={toasts} onCerrar={cerrar} />
    </div>
  );
}
