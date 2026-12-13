import type { Env } from '../config/env.js';
import { StorageService } from './storage.service.js';

const env = {
  S3_REGION: 'us-east-1',
  S3_ENDPOINT: 'http://localhost:9020',
  S3_FORCE_PATH_STYLE: true,
  S3_BUCKET: 's2t-media',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
  S3_PUBLIC_URL: 'http://localhost:9020/s2t-media',
  S3_CREATE_BUCKET: false,
} as Env;

describe('StorageService', () => {
  const storage = new StorageService(env);

  it('presigns a POST restricted to type and size', async () => {
    const result = await storage.presign({ kind: 'player-photo', contentType: 'image/png' });
    expect(result.url).toContain('s2t-media');
    expect(result.fields['Content-Type']).toBe('image/png');
    expect(result.fields['key']).toMatch(/^player-photo\/\d{4}\/[\w-]+\.png$/);
    expect(result.publicUrl).toBe(`http://localhost:9020/s2t-media/${result.fields['key']}`);
    const policy = JSON.parse(Buffer.from(result.fields['Policy']!, 'base64').toString());
    expect(policy.conditions).toContainEqual(['content-length-range', 1, 5 * 1024 * 1024]);
  });

  it('accepts only URLs from our bucket', () => {
    const ok = 'http://localhost:9020/s2t-media/player-photo/2027/0b1c2d3e-aaaa-bbbb.jpg';
    expect(() => storage.assertOwnedUrl(ok)).not.toThrow();
    expect(() => storage.assertOwnedUrl(null)).not.toThrow();
    for (const bad of [
      'https://evil.example/x.jpg',
      'http://localhost:9020/s2t-media/../secret.jpg',
      'http://localhost:9020/s2t-media/player-photo/2027/x.exe',
      'http://localhost:9020/s2t-media-other/player-photo/2027/x.jpg',
    ]) {
      expect(() => storage.assertOwnedUrl(bad)).toThrow();
    }
  });

  it('presigns rulebook PDFs up to 10 MB', async () => {
    const result = await storage.presignDocument({
      kind: 'tournament-rulebook',
      contentType: 'application/pdf',
    });
    expect(result.fields['Content-Type']).toBe('application/pdf');
    expect(result.fields['key']).toMatch(/^tournament-rulebook\/\d{4}\/[\w-]+\.pdf$/);
    const policy = JSON.parse(Buffer.from(result.fields['Policy']!, 'base64').toString());
    expect(policy.conditions).toContainEqual(['content-length-range', 1, 10 * 1024 * 1024]);
    expect(() => storage.assertOwnedDocumentUrl(result.publicUrl)).not.toThrow();
  });

  it('accepts only rulebook PDFs from our bucket as documents', () => {
    expect(() => storage.assertOwnedDocumentUrl(null)).not.toThrow();
    for (const bad of [
      'https://evil.example/rules.pdf',
      'http://localhost:9020/s2t-media/player-photo/2027/0b1c2d3e.jpg',
      'http://localhost:9020/s2t-media/tournament-rulebook/2027/x.exe',
      'http://localhost:9020/s2t-media/tournament-rulebook/../x.pdf',
    ]) {
      expect(() => storage.assertOwnedDocumentUrl(bad)).toThrow();
    }
  });
});
