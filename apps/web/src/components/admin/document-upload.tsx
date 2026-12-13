'use client';

import { type DocumentKind, MAX_DOCUMENT_BYTES } from '@s2t/shared';
import { FileTextIcon, Loader2Icon, XIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { uploadDocument } from '@/lib/upload';
import { messages } from '@/messages/pt-BR';

const t = messages.admin.upload;

/** Picks a PDF and uploads it straight to storage (admin only). */
export function DocumentUpload({
  id,
  kind,
  value,
  onChange,
  label,
}: {
  id: string;
  kind: DocumentKind;
  value: string | null | undefined;
  onChange: (url: string | null) => void;
  label: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (file.type !== 'application/pdf' || file.size > MAX_DOCUMENT_BYTES) {
      toast.error(t.documentInvalid);
      return;
    }
    setBusy(true);
    try {
      onChange(await uploadDocument(file, kind));
    } catch {
      toast.error(t.documentFailed);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="bg-muted flex size-14 shrink-0 items-center justify-center rounded-md border">
        <FileTextIcon
          className={value ? 'text-brand-ink size-6' : 'text-muted-foreground size-5'}
          aria-hidden
        />
      </span>
      {value ? (
        <a
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-ink text-sm font-medium underline underline-offset-2"
        >
          {t.documentView}
        </a>
      ) : (
        <span className="text-muted-foreground text-sm">{t.documentEmpty}</span>
      )}
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="application/pdf"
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
            <Loader2Icon className="animate-spin" /> {t.uploading}
          </>
        ) : value ? (
          t.change
        ) : (
          t.documentChoose
        )}
      </Button>
      {value && !busy && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t.remove}
          onClick={() => onChange(null)}
        >
          <XIcon />
        </Button>
      )}
    </div>
  );
}
