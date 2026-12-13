import { z } from 'zod';

export const UploadKind = z.enum(['player-photo', 'team-crest', 'division-banner', 'prize-image']);
export type UploadKind = z.infer<typeof UploadKind>;

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const PresignUploadRequest = z.object({
  kind: UploadKind,
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
});
export type PresignUploadRequest = z.infer<typeof PresignUploadRequest>;

/** Documents (PDF) uploaded by admins, e.g. the tournament rulebook. */
export const DocumentKind = z.enum(['tournament-rulebook']);
export type DocumentKind = z.infer<typeof DocumentKind>;

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export const PresignDocumentRequest = z.object({
  kind: DocumentKind,
  contentType: z.literal('application/pdf'),
});
export type PresignDocumentRequest = z.infer<typeof PresignDocumentRequest>;

/** Browser sends a multipart POST to `url` with `fields` + the file as `file` (last field). */
export interface PresignUploadResponse {
  url: string;
  fields: Record<string, string>;
  publicUrl: string;
  maxBytes: number;
}
