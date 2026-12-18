import { SecretBox } from './secret-box.js';

describe('SecretBox', () => {
  const box = new SecretBox('x'.repeat(32));

  it('round-trips a secret and never stores it in clear', () => {
    const sealed = box.seal('smtp-password-123');
    expect(sealed).not.toContain('smtp-password-123');
    expect(box.open(sealed)).toBe('smtp-password-123');
    // Random IV: the same secret seals differently each time.
    expect(box.seal('smtp-password-123')).not.toBe(sealed);
  });

  it('refuses values from another key or tampered ones', () => {
    const sealed = box.seal('secret');
    expect(new SecretBox('y'.repeat(32)).open(sealed)).toBeNull();
    const parts = sealed.split('.');
    parts[3] = Buffer.from('other').toString('base64url');
    expect(box.open(parts.join('.'))).toBeNull();
    expect(box.open('garbage')).toBeNull();
  });
});
