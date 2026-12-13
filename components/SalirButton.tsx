'use client';

import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { IconoSalir } from './Iconos';

export default function SalirButton({ email }: { email: string }) {
  const router = useRouter();

  async function salir() {
    await createClient().auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  return (
    <button className="sec boton-icono" onClick={salir} title={`Salir (${email})`} aria-label="Salir">
      <IconoSalir />
      <span className="boton-texto">Salir</span>
    </button>
  );
}
