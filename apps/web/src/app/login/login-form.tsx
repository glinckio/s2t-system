'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type AuthUser, LoginRequest } from '@s2t/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRightIcon,
  CircleAlertIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Field } from '@/components/admin/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { qk } from '@/lib/admin-queries';
import { ApiError, api } from '@/lib/api';
import { destinationFor } from '@/lib/auth-redirect';
import { errorMessage } from '@/messages/errors.pt-BR';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.login;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<LoginRequest>({ resolver: zodResolver(LoginRequest) });

  async function onSubmit(values: LoginRequest) {
    setError(null);
    try {
      const user = await api.post<AuthUser>('/auth/login', values);
      queryClient.setQueryData(qk.me, user);
      router.replace(destinationFor(user.role, params.get('next')));
    } catch (e) {
      setError(errorMessage(e instanceof ApiError ? e.code : undefined));
    }
  }

  const { errors, isSubmitting } = form.formState;
  const icon =
    'text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2';

  return (
    <form className="flex flex-col gap-5" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Field id="email" label={t.email} error={errors.email && t.emailInvalid}>
        <div className="relative">
          <MailIcon className={icon} aria-hidden />
          <Input
            id="email"
            type="email"
            autoComplete="username"
            placeholder={t.emailPlaceholder}
            className="h-12 pl-10"
            aria-invalid={errors.email ? true : undefined}
            {...form.register('email')}
          />
        </div>
      </Field>
      <Field id="password" label={t.password}>
        <div className="relative">
          <LockIcon className={icon} aria-hidden />
          <Input
            id="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            className="h-12 pr-12 pl-10"
            {...form.register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? t.hidePassword : t.showPassword}
            aria-pressed={showPassword}
            title={showPassword ? t.hidePassword : t.showPassword}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full transition-colors focus-visible:ring-[3px] focus-visible:outline-none"
          >
            {showPassword ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
          </button>
        </div>
      </Field>
      {error && (
        <p
          className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-xl border px-3.5 py-3 text-sm"
          role="alert"
        >
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="group h-12 text-base" disabled={isSubmitting}>
        {isSubmitting ? t.submitting : t.submit}
        {!isSubmitting && (
          <ArrowRightIcon
            className="transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        )}
      </Button>
    </form>
  );
}
