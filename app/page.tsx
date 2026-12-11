import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { normalizarContacto } from '@/lib/contactos';
import Panel from '@/components/Panel';
import { COLUMNAS_PROSPECTO, type Contacto, type Negocio, type Prospecto } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ negocio?: string; vista?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // RLS devuelve solo los negocios donde el usuario es miembro.
  const { data, error } = await supabase.from('negocios').select('id, nombre, rubro').order('nombre');
  if (error) throw new Error(`No se pudieron cargar los negocios: ${error.message}`);
  const negocios = (data ?? []) as Negocio[];

  if (negocios.length === 0) {
    return (
      <main className="vacio">
        <h1>Todavía no tenés un negocio asignado</h1>
        <p>Pedile a NexoIA que te vincule a tu negocio. Tu usuario: {user.email}</p>
      </main>
    );
  }

  // Negocio a mostrar: el del link, si no el último que usó (cookie) y si no el primero por nombre.
  const { negocio: param, vista } = await searchParams;
  const ultimo = (await cookies()).get('negocio')?.value;
  const negocio =
    negocios.find((n) => n.id === param) ?? negocios.find((n) => n.id === ultimo) ?? negocios[0];

  const { data: contactos, error: errorContactos } = await supabase
    .from('contactos')
    .select('*')
    .eq('negocio_id', negocio.id)
    .order('updated_at', { ascending: false })
    .limit(500);
  if (errorContactos) throw new Error(`No se pudieron cargar los contactos: ${errorContactos.message}`);

  // Prospectos (etapa previa). Si la tabla no existe o falla, el panel sigue igual sin esa etapa.
  const { data: prospectos } = await supabase
    .from('prospectos')
    .select(COLUMNAS_PROSPECTO)
    .eq('negocio_id', negocio.id)
    .order('id')
    .limit(1000);

  return (
    <Panel
      key={negocio.id}
      negocio={negocio}
      negocios={negocios}
      contactosIniciales={((contactos ?? []) as Contacto[]).map(normalizarContacto)}
      prospectosIniciales={(prospectos ?? []) as Prospecto[]}
      email={user.email ?? ''}
      userId={user.id}
      vistaInicial={vista === 'tablero' || vista === 'grilla' ? vista : null}
      ahoraInicial={Date.now()}
    />
  );
}
