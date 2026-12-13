import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalSections } from '@/components/public/legal-document';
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
        <h1 className="font-display text-4xl">{t.title}</h1>
        <p className="text-muted-foreground text-sm">{t.updated}</p>
        <LegalSections document={t} />
      </main>
    </PublicShell>
  );
}
