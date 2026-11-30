'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type AuthUser, LoginRequest } from '@s2t/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Field } from '@/components/admin/field';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

  return (
    <Card className="shadow-float w-full max-w-sm">
      <CardHeader>
        <CardTitle className="font-display text-2xl">{t.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <Field id="email" label={t.email} error={errors.email && messages.admin.users.email}>
            <Input id="email" type="email" autoComplete="username" {...form.register('email')} />
          </Field>
          <Field id="password" label={t.password}>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              {...form.register('password')}
            />
          </Field>
          {error && (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={isSubmitting}>
            {isSubmitting ? t.submitting : t.submit}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
