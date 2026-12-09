'use client';

import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function SalirButton({ email }: { email: string }) {
  const router = useRouter();

  async function salir() {
    await createClient().auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  return (
    <button className="sec" onClick={salir} title={email}>
      Salir
    </button>
  );
}
