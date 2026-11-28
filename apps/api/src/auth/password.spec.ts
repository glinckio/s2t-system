import { getDummyHash, hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('verifies the right password only', async () => {
    const hashed = await hashPassword('correct horse');
    expect(hashed.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hashed, 'correct horse')).toBe(true);
    expect(await verifyPassword(hashed, 'wrong')).toBe(false);
  });

  it('returns false for malformed hashes', async () => {
    expect(await verifyPassword('not-a-hash', 'x')).toBe(false);
  });

  it('dummy hash is a real argon2 hash and stable', async () => {
    const dummy = await getDummyHash();
    expect(dummy.startsWith('$argon2id$')).toBe(true);
    expect(await getDummyHash()).toBe(dummy);
  });
});
