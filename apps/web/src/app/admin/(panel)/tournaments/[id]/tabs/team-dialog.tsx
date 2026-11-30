'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { rosterSizeLimits } from '@s2t/domain';
import { ContactInput, type Gender, PlayerInput } from '@s2t/shared';
import { PlusIcon, TrashIcon } from 'lucide-react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormError } from '@/components/admin/form-error';
import { Field } from '@/components/admin/field';
import { ImageUpload } from '@/components/admin/image-upload';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Separator } from '@/components/ui/separator';
import { qk } from '@/lib/admin-queries';
import type { Division, Team } from '@/lib/admin-types';
import { api } from '@/lib/api';
import { divisionLabel } from '@/lib/format';
import { formatPhone, withPhoneMask } from '@/lib/phone';
import { useApiMutation } from '@/lib/use-api-mutation';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.teams;

const Schema = z.object({
  /** Quartet only (validated below): a duo is named after its two players. */
  name: z.string().trim().max(80),
  crestUrl: z.string().nullable(),
  seed: z.string().regex(/^\d*$/),
  contact: ContactInput.extend({ email: z.string().trim().max(200) }),
  players: z.array(PlayerInput.extend({ photoUrl: z.string().nullable() })),
  confirmed: z.boolean(),
});
type Values = z.infer<typeof Schema>;

function defaultGender(division: Division, index: number): Gender {
  if (division.category === 'MIXED') return index % 2 === 0 ? 'MALE' : 'FEMALE';
  return division.category;
}

export function TeamDialog({
  division,
  tournamentId,
  team,
  onClose,
}: {
  division: Division;
  tournamentId: string;
  team: Team | undefined;
  onClose: () => void;
}) {
  const limits = rosterSizeLimits({
    modality: division.modality,
    category: division.category,
    maxReserves: division.rules.maxReserves,
  });

  const isQuartet = division.modality === 'QUARTET';
  const schema = isQuartet
    ? Schema.extend({ name: z.string().trim().min(1, t.nameRequired).max(80) })
    : Schema;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: team
      ? {
          name: team.name,
          crestUrl: team.crestUrl,
          seed: team.seed ? String(team.seed) : '',
          contact: {
            name: team.contactName,
            phone: formatPhone(team.contactPhone),
            email: team.contactEmail ?? '',
          },
          players: team.players.map(({ player }) => ({
            name: player.name,
            gender: player.gender,
            photoUrl: player.photoUrl,
          })),
          confirmed: team.registrationStatus === 'CONFIRMED',
        }
      : {
          name: '',
          crestUrl: null,
          seed: '',
          contact: { name: '', phone: '', email: '' },
          players: Array.from({ length: limits.min }, (_, i) => ({
            name: '',
            gender: defaultGender(division, i),
            photoUrl: null,
          })),
          confirmed: false,
        },
  });
  const players = useFieldArray({ control: form.control, name: 'players' });
  const invalidate = [qk.teams(division.id), qk.divisions(tournamentId)];

  const save = useApiMutation(
    (v: Values) => {
      const body = {
        name: isQuartet ? v.name : undefined,
        crestUrl: v.crestUrl,
        seed: v.seed ? Number(v.seed) : null,
        contact: { name: v.contact.name, phone: v.contact.phone, email: v.contact.email || null },
        players: v.players.map((p) => ({ name: p.name, gender: p.gender, photoUrl: p.photoUrl })),
      };
      return team
        ? api.patch(`/teams/${team.id}`, { ...body, version: team.version })
        : api.post(`/divisions/${division.id}/teams`, { ...body, confirmed: v.confirmed });
    },
    { invalidate, success: t.saved, onSuccess: onClose },
  );

  const { errors } = form.formState;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {team ? t.edit : t.new} · {divisionLabel(division)}
          </DialogTitle>
        </DialogHeader>
        <form
          id="team-form"
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((v) => save.mutate(v))}
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            {isQuartet ? (
              <Field id="tm-name" label={t.fields.name} error={errors.name?.message}>
                <Input id="tm-name" {...form.register('name')} />
              </Field>
            ) : (
              <p className="text-muted-foreground self-end text-sm">{t.duoNameHint}</p>
            )}
            <Field id="tm-seed" label={t.fields.seed} hint={t.fields.seedHint}>
              <Input id="tm-seed" inputMode="numeric" {...form.register('seed')} />
            </Field>
          </div>
          {isQuartet && (
            <Field id="tm-crest" label={`${t.fields.crest} (${messages.common.optional})`}>
              <Controller
                control={form.control}
                name="crestUrl"
                render={({ field }) => (
                  <ImageUpload
                    kind="team-crest"
                    label={t.fields.crest}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </Field>
          )}

          <Separator />
          <div className="flex items-center justify-between">
            <p className="font-medium">
              {t.players}{' '}
              <span className="text-muted-foreground text-sm font-normal">
                {t.rosterHint(limits.min, limits.max)}
              </span>
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={players.fields.length >= limits.max}
              onClick={() =>
                players.append({
                  name: '',
                  gender: defaultGender(division, players.fields.length),
                  photoUrl: null,
                })
              }
            >
              <PlusIcon /> {t.fields.addPlayer}
            </Button>
          </div>
          <ul className="flex flex-col gap-3">
            {players.fields.map((field, index) => (
              <li key={field.id} className="flex flex-col gap-2 rounded-lg border p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
                  <Field
                    id={`pl-${index}-name`}
                    label={`${t.fields.playerName} ${index + 1}`}
                    error={errors.players?.[index]?.name?.message}
                  >
                    <Input id={`pl-${index}-name`} {...form.register(`players.${index}.name`)} />
                  </Field>
                  <Field id={`pl-${index}-gender`} label={t.fields.gender}>
                    {/* Single-gender categories offer only the valid option (a disabled
                        field would be submitted as undefined by react-hook-form). */}
                    <NativeSelect
                      id={`pl-${index}-gender`}
                      {...form.register(`players.${index}.gender`)}
                    >
                      {(division.category === 'MIXED'
                        ? (['MALE', 'FEMALE'] as const)
                        : [division.category]
                      ).map((g) => (
                        <option key={g} value={g}>
                          {messages.gender[g]}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t.fields.removePlayer}
                    disabled={players.fields.length <= limits.min}
                    onClick={() => players.remove(index)}
                  >
                    <TrashIcon />
                  </Button>
                </div>
                {!isQuartet && (
                  <Controller
                    control={form.control}
                    name={`players.${index}.photoUrl`}
                    render={({ field: photo }) => (
                      <ImageUpload
                        kind="player-photo"
                        label={`${t.fields.photo} ${index + 1}`}
                        value={photo.value}
                        onChange={photo.onChange}
                      />
                    )}
                  />
                )}
              </li>
            ))}
          </ul>

          <Separator />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="tm-cname" label={t.fields.contactName} error={errors.contact?.name?.message}>
              <Input id="tm-cname" {...form.register('contact.name')} />
            </Field>
            <Field
              id="tm-cphone"
              label={t.fields.contactPhone}
              error={errors.contact?.phone ? messages.register.invalidPhone : undefined}
            >
              <Input
                id="tm-cphone"
                type="tel"
                inputMode="tel"
                {...withPhoneMask(form.register('contact.phone'))}
              />
            </Field>
            <Field id="tm-cemail" label={`${t.fields.contactEmail} (${messages.common.optional})`}>
              <Input id="tm-cemail" type="email" {...form.register('contact.email')} />
            </Field>
          </div>
          {!team && (
            <Controller
              control={form.control}
              name="confirmed"
              render={({ field }) => (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="tm-confirmed"
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                  />
                  <Label htmlFor="tm-confirmed">{t.fields.confirmed}</Label>
                </div>
              )}
            />
          )}
        </form>
        <FormError error={save.error} />
        <DialogFooter>
          <Button type="submit" form="team-form" disabled={save.isPending}>
            {save.isPending ? messages.common.saving : messages.common.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
