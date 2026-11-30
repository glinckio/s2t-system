import type { Metadata, Viewport } from 'next';
import { Archivo, Geist, Geist_Mono, Permanent_Marker } from 'next/font/google';
import { messages } from '@/messages/pt-BR';
import { Providers } from './providers';
import './globals.css';

/** UI, forms, tables and every number (tabular figures). */
const geist = Geist({
  variable: '--font-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

/** Titles and tournament names only: wide, heavy Archivo (same weight as the crest). */
const archivo = Archivo({
  variable: '--font-archivo',
  subsets: ['latin'],
  axes: ['wdth'],
  style: ['normal', 'italic'],
});

/** Hand-written aside on the home poster ("só dois toques!"). One use only. */
const marker = Permanent_Marker({
  variable: '--font-marker',
  subsets: ['latin'],
  weight: '400',
});

export const metadata: Metadata = {
  title: { default: messages.app.name, template: `%s · ${messages.app.name}` },
  description: messages.app.description,
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    siteName: messages.app.name,
    title: messages.app.name,
    description: messages.app.description,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1020' },
  ],
  colorScheme: 'dark light',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="pt-BR"
      // next-themes sets the theme class before hydration.
      suppressHydrationWarning
      className={`${geist.variable} ${geistMono.variable} ${archivo.variable} ${marker.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
