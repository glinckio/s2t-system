import type { Metadata } from 'next';
import { PublicShell } from '@/components/public/public-shell';
import { messages } from '@/messages/pt-BR';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: messages.register.title };

export default function RegisterPage() {
  return (
    <PublicShell bar={false}>
      <RegisterForm />
    </PublicShell>
  );
}
