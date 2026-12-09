'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { ESTADOS, TEMP_LABEL, type Contacto, type Estado, type Negocio } from '@/lib/types';
import ContactoDialog from './ContactoDialog';
import PushToggle from './PushToggle';
import SalirButton from './SalirButton';

interface Props {
  negocio: Negocio;
  contactosIniciales: Contacto[];
  email: string;
}

export default function Panel({ negocio, contactosIniciales, email }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [contactos, setContactos] = useState<Contacto[]>(contactosIniciales);
  const [busqueda, setBusqueda] = useState('');
  const [temp, setTemp] = useState('');
  const [abierto, setAbierto] = useState<Contacto | null>(null);
  const [recientes, setRecientes] = useState<Set<number>>(new Set());

  useEffect(() => setContactos(contactosIniciales), [contactosIniciales]);

  // Realtime: cualquier alta o cambio que haga el bot aparece al instante.
  useEffect(() => {
    const canal = supabase
      .channel(`contactos-${negocio.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'contactos', filter: `negocio_id=eq.${negocio.id}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as Partial<Contacto>).id;
            setContactos((prev) => prev.filter((c) => c.id !== id));
            return;
          }
          const nuevo = payload.new as Contacto;
          setContactos((prev) => {
            const resto = prev.filter((c) => c.id !== nuevo.id);
            return [nuevo, ...resto];
          });
          setRecientes((prev) => new Set(prev).add(nuevo.id));
          setTimeout(() => {
            setRecientes((prev) => {
              const s = new Set(prev);
              s.delete(nuevo.id);
              return s;
            });
          }, 6000);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [supabase, negocio.id]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return contactos.filter(
      (c) =>
        (!temp || c.temperatura === temp) &&
        (!q || [c.nombre, c.telefono, c.interes, c.email].join(' ').toLowerCase().includes(q)),
    );
  }, [contactos, busqueda, temp]);

  const kpis = useMemo(() => {
    const calientes = contactos.filter((c) => c.temperatura === 'caliente').length;
    const ganados = contactos.filter((c) => c.estado === 'Ganado').length;
    const conPuntaje = contactos.filter((c) => c.puntaje != null);
    const promedio = conPuntaje.length
      ? Math.round(conPuntaje.reduce((a, c) => a + (c.puntaje ?? 0), 0) / conPuntaje.length)
      : 0;
    return { total: contactos.length, calientes, ganados, promedio };
  }, [contactos]);

  async function guardar(id: number, estado: Estado, notas: string) {
    const anterior = contactos;
    setContactos((prev) => prev.map((c) => (c.id === id ? { ...c, estado, notas } : c)));
    const { error } = await supabase.from('contactos').update({ estado, notas }).eq('id', id);
    if (error) {
      setContactos(anterior);
      alert('No se pudo guardar. Probá de nuevo.');
      return false;
    }
    return true;
  }

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <Link href="/" className="volver">← Prospectos</Link>
          <h1>{negocio.nombre}</h1>
          <small>Contactos captados por el chatbot · NexoIA</small>
        </div>
        <div className="topbar-actions">
          <PushToggle />
          <SalirButton email={email} />
        </div>
      </header>

      <section className="kpis">
        <div className="kpi"><b>{kpis.total}</b><span>Contactos</span></div>
        <div className="kpi"><b>{kpis.calientes}</b><span>Calientes 🔥</span></div>
        <div className="kpi"><b>{kpis.promedio}</b><span>Puntaje promedio</span></div>
        <div className="kpi"><b>{kpis.ganados}</b><span>Ganados</span></div>
      </section>

      <div className="filtros">
        <input
          placeholder="Buscar por nombre, teléfono o interés…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        <select value={temp} onChange={(e) => setTemp(e.target.value)} aria-label="Temperatura">
          <option value="">Todas</option>
          <option value="caliente">Calientes</option>
          <option value="tibio">Tibios</option>
          <option value="frio">Fríos</option>
        </select>
      </div>

      <main className="board">
        {ESTADOS.map((estado) => {
          const lista = filtrados
            .filter((c) => (c.estado ?? 'Nuevo') === estado)
            .sort((a, b) => (b.puntaje ?? 0) - (a.puntaje ?? 0));
          return (
            <section key={estado} className="col">
              <h2>
                {estado}
                <span>{lista.length}</span>
              </h2>
              {lista.length === 0 && <p className="empty">Sin contactos</p>}
              {lista.map((c) => (
                <button
                  key={c.id}
                  className={`card${recientes.has(c.id) ? ' nuevo' : ''}`}
                  onClick={() => setAbierto(c)}
                >
                  <div className="card-top">
                    <span className="name">{c.nombre || 'Sin nombre'}</span>
                    <span className={`pill ${c.temperatura ?? ''}`}>
                      {c.temperatura ? TEMP_LABEL[c.temperatura] : 'Sin calificar'}
                    </span>
                  </div>
                  {c.interes && <div className="meta">{c.interes}</div>}
                  {c.resumen && <div className="res">{c.resumen}</div>}
                  <div className="score">
                    <i style={{ width: `${Math.min(100, c.puntaje ?? 0)}%` }} />
                  </div>
                </button>
              ))}
            </section>
          );
        })}
      </main>

      {abierto && (
        <ContactoDialog
          contacto={contactos.find((c) => c.id === abierto.id) ?? abierto}
          onClose={() => setAbierto(null)}
          onGuardar={async (estado, notas) => {
            if (await guardar(abierto.id, estado, notas)) setAbierto(null);
          }}
        />
      )}
    </div>
  );
}
