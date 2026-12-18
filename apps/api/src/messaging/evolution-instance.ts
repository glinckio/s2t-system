import type { WhatsAppState } from '@s2t/shared';

/** Evolution API v2 instance-controller answers, read defensively (shapes vary by version). */

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null;
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** `GET /instance/connectionState/{instance}` → open | connecting | close. */
export function stateFromResponse(body: unknown): WhatsAppState {
  const b = obj(body);
  const state = str(obj(b?.instance)?.state) ?? str(b?.state);
  return state === 'open' || state === 'connecting' ? state : 'close';
}

/**
 * `GET /instance/connect/{instance}` → QR code (data URL) and pairing code. Already
 * connected instances answer with their state instead.
 */
export function connectFromResponse(body: unknown): {
  qrCode: string | null;
  pairingCode: string | null;
  state: WhatsAppState | null;
} {
  const b = obj(body);
  const base64 = str(b?.base64) ?? str(obj(b?.qrcode)?.base64);
  const qrCode = base64
    ? base64.startsWith('data:')
      ? base64
      : `data:image/png;base64,${base64}`
    : null;
  const pairingCode = str(b?.pairingCode) ?? str(obj(b?.qrcode)?.pairingCode);
  const state = str(obj(b?.instance)?.state);
  return {
    qrCode,
    pairingCode,
    state: state === 'open' || state === 'connecting' || state === 'close' ? state : null,
  };
}

/** `GET /instance/fetchInstances?instanceName=` → connected number and profile name. */
export function ownerFromResponse(
  body: unknown,
  instance: string,
): { number: string | null; profileName: string | null } {
  const list = Array.isArray(body) ? body : [body];
  for (const item of list) {
    const o = obj(item);
    const inner = obj(o?.instance) ?? o;
    const name = str(inner?.name) ?? str(inner?.instanceName);
    if (!inner || (name && name !== instance)) continue;
    const jid = str(inner.ownerJid) ?? str(inner.owner);
    const digits = jid ? jid.split('@')[0]!.split(':')[0]!.replace(/\D/g, '') : '';
    return {
      number: digits.length >= 10 ? digits : null,
      profileName: str(inner.profileName),
    };
  }
  return { number: null, profileName: null };
}
