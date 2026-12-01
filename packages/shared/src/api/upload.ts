import { z } from 'zod';

export const UploadKind = z.enum([
  'player-photo',
  'team-crest',
  'tournament-banner',
  'prize-image',
]);
export type UploadKind = z.infer<typeof UploadKind>;

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const PresignUploadRequest = z.object({
  kind: UploadKind,
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
});
export type PresignUploadRequest = z.infer<typeof PresignUploadRequest>;

/** Browser sends a multipart POST to `url` with `fields` + the file as `file` (last field). */
export interface PresignUploadResponse {
  url: string;
  fields: Record<string, string>;
  publicUrl: string;
  maxBytes: number;
}
