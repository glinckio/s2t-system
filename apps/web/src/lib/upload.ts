import type { DocumentKind, PresignUploadResponse, UploadKind } from '@s2t/shared';
import { api } from './api';

const MAX_SIDE: Record<UploadKind, number> = {
  'player-photo': 512,
  'team-crest': 512,
  'division-banner': 1920,
  'prize-image': 1280,
};

/** Photos and crests are cropped to a square; banners and prize images keep their shape. */
export const isSquareKind = (kind: UploadKind) => kind === 'player-photo' || kind === 'team-crest';

/**
 * Resizes in the browser before upload (phones take 4000px photos; TVs and phones
 * only need small images). Photos/crests are center-cropped to a square.
 */
export async function prepareImage(file: File, kind: UploadKind): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const square = isSquareKind(kind);
  const sourceW = square ? Math.min(bitmap.width, bitmap.height) : bitmap.width;
  const sourceH = square ? sourceW : bitmap.height;
  const sx = (bitmap.width - sourceW) / 2;
  const sy = (bitmap.height - sourceH) / 2;
  const scale = Math.min(1, MAX_SIDE[kind] / Math.max(sourceW, sourceH));
  const w = Math.round(sourceW * scale);
  const h = Math.round(sourceH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  ctx.drawImage(bitmap, sx, sy, sourceW, sourceH, 0, 0, w, h);
  bitmap.close();

  // Safari (iOS) cannot encode WebP and silently returns PNG: use whatever was produced.
  const encode = (type: string) =>
    new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), type, 0.85),
    );
  const webp = await encode('image/webp');
  return webp.type === 'image/webp' ? webp : encode('image/png');
}

const EXTENSION: Record<string, string> = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

/** Presign → direct POST to storage → public URL to save on the entity. */
export async function uploadImage(file: File, kind: UploadKind): Promise<string> {
  const blob = await prepareImage(file, kind);
  const contentType = blob.type in EXTENSION ? blob.type : 'image/png';
  const presign = await api.post<PresignUploadResponse>('/uploads/presign', { kind, contentType });
  const form = new FormData();
  for (const [key, value] of Object.entries(presign.fields)) form.append(key, value);
  form.append('file', blob, `image.${EXTENSION[contentType]}`);
  const res = await fetch(presign.url, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`upload failed: ${res.status}`);
  return presign.publicUrl;
}

/** Presign (admin only) → direct POST of the PDF to storage → public URL. */
export async function uploadDocument(file: File, kind: DocumentKind): Promise<string> {
  const presign = await api.post<PresignUploadResponse>('/uploads/presign-document', {
    kind,
    contentType: 'application/pdf',
  });
  const form = new FormData();
  for (const [key, value] of Object.entries(presign.fields)) form.append(key, value);
  form.append('file', file, 'document.pdf');
  const res = await fetch(presign.url, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`upload failed: ${res.status}`);
  return presign.publicUrl;
}
