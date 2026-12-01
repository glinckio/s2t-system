'use client';

import type { UploadKind } from '@s2t/shared';
import { ImageIcon, Loader2Icon, XIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { isSquareKind, uploadImage } from '@/lib/upload';
import { messages } from '@/messages/pt-BR';

interface ImageUploadProps {
  kind: UploadKind;
  value: string | null | undefined;
  onChange: (url: string | null) => void;
  label: string;
}

const ACCEPT = 'image/jpeg,image/png,image/webp';

/** Picks an image, resizes it in the browser and uploads straight to storage. */
export function ImageUpload({ kind, value, onChange, label }: ImageUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const frame = isSquareKind(kind)
    ? 'size-14 rounded-full'
    : kind === 'prize-image'
      ? 'size-20 rounded-md'
      : 'h-14 w-28 rounded-md';

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!ACCEPT.split(',').includes(file.type)) {
      toast.error(messages.admin.upload.invalid);
      return;
    }
    setBusy(true);
    try {
      onChange(await uploadImage(file, kind));
    } catch {
      toast.error(messages.admin.upload.failed);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="flex items-center gap-3">
      <div
        className={`bg-muted flex shrink-0 items-center justify-center overflow-hidden border ${frame}`}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- user-uploaded, already resized
          <img
            src={value}
            alt={label}
            className={`size-full ${kind === 'prize-image' ? 'object-contain' : 'object-cover'}`}
          />
        ) : (
          <ImageIcon className="text-muted-foreground size-5" aria-hidden />
        )}
      </div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        aria-label={label}
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? (
          <>
            <Loader2Icon className="animate-spin" /> {messages.admin.upload.uploading}
          </>
        ) : value ? (
          messages.admin.upload.change
        ) : (
          messages.admin.upload.choose
        )}
      </Button>
      {value && !busy && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={messages.admin.upload.remove}
          onClick={() => onChange(null)}
        >
          <XIcon />
        </Button>
      )}
    </div>
  );
}
