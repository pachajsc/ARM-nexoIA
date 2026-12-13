'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setCargando(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setCargando(false);
    if (error) {
      setError(
        error.code === 'invalid_credentials'
          ? 'Email o contraseña incorrectos.'
          : `No se pudo iniciar sesión: ${error.message}`,
      );
      return;
    }
    router.replace('/');
    router.refresh();
  }

  return (
    <main className="login">
      <form onSubmit={entrar} className="login-card">
        <div className="brand">
          <Image className="marca marca-grande" src="/icons/icon-192.png" alt="" width={56} height={56} priority />
          <h1 className="logo">
            Nexo<span className="grad">IA</span>
            <small>CRM</small>
          </h1>
          <p>Tus contactos de WhatsApp, calificados por IA</p>
        </div>
        <label>
          Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={cargando}>
          {cargando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}
