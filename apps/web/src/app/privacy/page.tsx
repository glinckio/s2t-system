import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicShell } from '@/components/public/public-shell';
import { messages } from '@/messages/pt-BR';

const t = messages.privacy;

export const metadata: Metadata = { title: t.title };

export default function PrivacyPage() {
  return (
    <PublicShell>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-6">
        <Link href="/" className="text-muted-foreground text-sm hover:underline">
          ← {messages.register.backHome}
        </Link>
        <h1 className="font-display text-4xl font-medium tracking-tight">{t.title}</h1>
        <p className="text-muted-foreground text-sm">{t.updated}</p>
        {t.sections.map((section) => (
          <section key={section.heading} className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">{section.heading}</h2>
            <p className="text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </main>
    </PublicShell>
  );
}
