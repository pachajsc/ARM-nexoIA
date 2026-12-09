import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Grilla from '@/components/Grilla';
import Panel from '@/components/Panel';
import type { Contacto } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ negocio?: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // RLS devuelve solo los negocios donde el usuario es miembro.
  const { data: negocios, error } = await supabase
    .from('negocios')
    .select('id, nombre, rubro, total:contactos(count), calientes:contactos(count)')
    .eq('calientes.temperatura', 'caliente')
    .order('nombre');

  if (error) throw new Error(`No se pudieron cargar los negocios: ${error.message}`);

  if (!negocios || negocios.length === 0) {
    return (
      <main className="vacio">
        <h1>Todavía no tenés un negocio asignado</h1>
        <p>Pedile a NexoIA que te vincule a tu negocio. Tu usuario: {user.email}</p>
      </main>
    );
  }

  const { negocio: negocioParam } = await searchParams;
  const negocio = negocios.find((n) => n.id === negocioParam);

  // Sin negocio elegido se muestra la grilla de prospectos.
  if (!negocio) {
    return (
      <Grilla
        email={user.email ?? ''}
        negocios={negocios.map((n) => ({
          id: n.id,
          nombre: n.nombre,
          rubro: n.rubro,
          contactos: n.total[0]?.count ?? 0,
          calientes: n.calientes[0]?.count ?? 0,
        }))}
      />
    );
  }

  const { data: contactos } = await supabase
    .from('contactos')
    .select('*')
    .eq('negocio_id', negocio.id)
    .order('updated_at', { ascending: false })
    .limit(500);

  return (
    <Panel
      key={negocio.id}
      negocio={{ id: negocio.id, nombre: negocio.nombre, rubro: negocio.rubro }}
      contactosIniciales={(contactos ?? []) as Contacto[]}
      email={user.email ?? ''}
    />
  );
}
