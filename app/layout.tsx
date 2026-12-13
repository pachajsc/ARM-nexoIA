import type { Metadata, Viewport } from 'next';
import { Sora } from 'next/font/google';
import SWRegister from '@/components/SWRegister';
import { SCRIPT_TEMA } from '@/lib/tema';
import './globals.css';

// Misma tipografía que la web de NexoIA.
const sora = Sora({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sora',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'NexoIA CRM',
  description: 'Contactos captados por tu chatbot de WhatsApp',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'NexoIA CRM', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
};

export const viewport: Viewport = {
  themeColor: '#04070f',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: el script de tema agrega data-tema al <html> antes de que React lo tome.
    <html lang="es" className={sora.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body>
        <SWRegister />
        {children}
      </body>
    </html>
  );
}
