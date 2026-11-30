import { Suspense } from 'react';
import { Wordmark } from '@/components/public/public-shell';
import { LoginForm } from './login-form';

export default function LoginPage() {
  return (
    <main className="bg-dusk flex min-h-svh flex-1 flex-col items-center justify-center gap-6 p-4">
      <Wordmark className="text-4xl" />
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
