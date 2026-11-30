'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CreateUserRequest, type UserRole } from '@s2t/shared';
import { PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormError } from '@/components/admin/form-error';
import { Field } from '@/components/admin/field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { qk, useMe, useUsers } from '@/lib/admin-queries';
import type { User } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.users;

export function UsersScreen() {
  const users = useUsers();
  const me = useMe();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">{t.title}</h1>
        <NewUserDialog />
      </div>
      {users.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="surface overflow-x-auto rounded-2xl">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.name}</TableHead>
                <TableHead className="hidden sm:table-cell">{t.email}</TableHead>
                <TableHead>{t.role}</TableHead>
                <TableHead className="text-right">{messages.common.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.data?.map((user) => (
                <UserRow key={user.id} user={user} isSelf={user.id === me.data?.id} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function UserRow({ user, isSelf }: { user: User; isSelf: boolean }) {
  const [password, setPassword] = useState<string | null>(null);
  const update = useApiMutation(
    (body: { active?: boolean; password?: string }) => api.patch(`/users/${user.id}`, body),
    { invalidate: [qk.users], success: t.saved, onSuccess: () => setPassword(null) },
  );

  return (
    <TableRow>
      <TableCell className="font-medium">
        {user.name}
        {!user.active && (
          <Badge variant="secondary" className="ml-2">
            {t.inactive}
          </Badge>
        )}
        <div className="text-muted-foreground text-xs sm:hidden">{user.email}</div>
      </TableCell>
      <TableCell className="hidden sm:table-cell">{user.email}</TableCell>
      <TableCell>{messages.role[user.role]}</TableCell>
      <TableCell className="text-right">
        <div className="flex flex-wrap justify-end gap-1">
          {password === null ? (
            <Button size="sm" variant="ghost" onClick={() => setPassword('')}>
              {t.resetPassword}
            </Button>
          ) : (
            <form
              className="flex gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (password.length >= 8) update.mutate({ password });
              }}
            >
              <Input
                type="password"
                aria-label={t.newPassword}
                placeholder={t.newPassword}
                autoComplete="new-password"
                className="w-36"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Button size="sm" type="submit" disabled={password.length < 8 || update.isPending}>
                {messages.common.save}
              </Button>
            </form>
          )}
          {!isSelf && (
            <Button
              size="sm"
              variant="outline"
              disabled={update.isPending}
              onClick={() => update.mutate({ active: !user.active })}
            >
              {user.active ? t.deactivate : t.activate}
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function NewUserDialog() {
  const [open, setOpen] = useState(false);
  const form = useForm<CreateUserRequest>({
    resolver: zodResolver(CreateUserRequest),
    defaultValues: { email: '', name: '', role: 'SCOREKEEPER', password: '' },
  });
  const create = useApiMutation((v: CreateUserRequest) => api.post('/users', v), {
    invalidate: [qk.users],
    success: t.created,
    onSuccess: () => {
      setOpen(false);
      form.reset();
    },
  });
  const { errors } = form.formState;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button>
            <PlusIcon /> {t.new}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.new}</DialogTitle>
        </DialogHeader>
        <form
          id="new-user"
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((v) => create.mutate(v))}
          noValidate
        >
          <Field id="u-name" label={t.name} error={errors.name && t.name}>
            <Input id="u-name" {...form.register('name')} />
          </Field>
          <Field id="u-email" label={t.email} error={errors.email && t.email}>
            <Input id="u-email" type="email" autoComplete="off" {...form.register('email')} />
          </Field>
          <Field id="u-role" label={t.role}>
            <NativeSelect id="u-role" {...form.register('role')}>
              {(['SCOREKEEPER', 'ADMIN'] as UserRole[]).map((r) => (
                <option key={r} value={r}>
                  {messages.role[r]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field
            id="u-password"
            label={t.password}
            hint={t.passwordHint}
            error={errors.password && t.passwordHint}
          >
            <Input
              id="u-password"
              type="password"
              autoComplete="new-password"
              {...form.register('password')}
            />
          </Field>
        </form>
        <FormError error={create.error} />
        <DialogFooter>
          <Button type="submit" form="new-user" disabled={create.isPending}>
            {create.isPending ? messages.common.saving : messages.common.create}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
