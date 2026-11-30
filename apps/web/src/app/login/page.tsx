import { Suspense } from 'react';
import { Logo } from '@/components/brand';
import { messages } from '@/messages/pt-BR';
import { LoginForm } from './login-form';

export default function LoginPage() {
  return (
    <main className="bg-background flex min-h-svh flex-1 flex-col items-center justify-center gap-6 p-4">
      <div className="flex flex-col items-center gap-3">
        <Logo className="size-20" label />
        <p className="font-display text-xl tracking-[-0.02em] uppercase">{messages.app.fullName}</p>
      </div>
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
