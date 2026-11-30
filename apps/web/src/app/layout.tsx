import type { Metadata, Viewport } from 'next';
import {
  Barlow_Condensed,
  Geist_Mono,
  Instrument_Serif,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import { messages } from '@/messages/pt-BR';
import { Providers } from './providers';
import './globals.css';

/** UI / body text. */
const jakarta = Plus_Jakarta_Sans({
  variable: '--font-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

/** Headlines: fine editorial serif (regular weight, italic accents). */
const instrumentSerif = Instrument_Serif({
  variable: '--font-serif',
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
});

/** Scores, numbers and section kickers (condensed sports type). */
const barlow = Barlow_Condensed({
  variable: '--font-barlow',
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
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
    { media: '(prefers-color-scheme: light)', color: '#faf7f1' },
    { media: '(prefers-color-scheme: dark)', color: '#0e1322' },
  ],
  colorScheme: 'dark light',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="pt-BR"
      // next-themes sets the theme class before hydration.
      suppressHydrationWarning
      className={`${jakarta.variable} ${geistMono.variable} ${instrumentSerif.variable} ${barlow.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
