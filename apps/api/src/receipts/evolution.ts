/**
 * Evolution API v2 (WhatsApp) webhook payloads, as far as receipts need them. Only
 * `messages.upsert` matters: a message that arrived on the organizer's number.
 */

export interface IncomingFile {
  messageId: string;
  /** Digits only, with country code ("5551999998888"). */
  senderPhone: string;
  senderName: string | null;
  /** Caption, or the file name for documents. */
  text: string | null;
  mimeType: string;
  receivedAt: Date;
  /** The raw webhook item, sent back to Evolution to download the media. */
  raw: Record<string, unknown>;
}

/** Files a receipt can be: photos/screenshots and PDFs. */
const ACCEPTED = /^(image\/(jpeg|png|webp)|application\/pdf)$/;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null;
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** "messages.upsert" / "MESSAGES_UPSERT" → "MESSAGES_UPSERT". */
const eventName = (event: unknown) => (str(event) ?? '').toUpperCase().replace(/\./g, '_');

/** Phone from a JID; LIDs (`@lid`) are opaque ids, not phone numbers. */
function phoneFromJid(jid: string | null): string | null {
  if (!jid) return null;
  const [local, domain] = jid.split('@');
  if (!domain || !['s.whatsapp.net', 'c.us'].includes(domain.toLowerCase())) return null;
  const digits = (local ?? '').split(':')[0]!.replace(/\D/g, '');
  return digits.length >= 10 ? digits : null;
}

/** The webhook `data` may be one message, an array, or `{ messages: [...] }`. */
function items(data: unknown): Obj[] {
  if (Array.isArray(data)) return data.map(obj).filter((o): o is Obj => o !== null);
  const one = obj(data);
  if (!one) return [];
  if (Array.isArray(one.messages)) return items(one.messages);
  return one.key ? [one] : [];
}

/**
 * Files (images/PDFs) sent to the organizer in private chats. Everything else — groups,
 * status updates, our own messages, text, audio, stickers — is dropped here, for free,
 * before any AI call.
 */
export function incomingFiles(payload: unknown): IncomingFile[] {
  const body = obj(payload);
  if (!body || eventName(body.event) !== 'MESSAGES_UPSERT') return [];

  const files: IncomingFile[] = [];
  for (const item of items(body.data)) {
    const key = obj(item.key);
    if (!key || key.fromMe === true) continue;
    const remoteJid = str(key.remoteJid);
    if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') continue;
    const messageId = str(key.id);
    const senderPhone =
      phoneFromJid(remoteJid) ??
      phoneFromJid(str(key.remoteJidAlt)) ??
      phoneFromJid(str(key.senderPn));
    if (!messageId || !senderPhone) continue;

    const message = obj(item.message);
    const docWrapper = obj(obj(message?.documentWithCaptionMessage)?.message);
    const media =
      obj(message?.imageMessage) ??
      obj(message?.documentMessage) ??
      obj(docWrapper?.documentMessage);
    const mimeType = str(media?.mimetype)?.split(';')[0]?.toLowerCase();
    if (!media || !mimeType || !ACCEPTED.test(mimeType)) continue;

    const seconds = Number(item.messageTimestamp);
    files.push({
      messageId,
      senderPhone,
      senderName: str(item.pushName),
      text: str(media.caption) ?? str(media.fileName),
      mimeType,
      receivedAt: Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : new Date(),
      raw: item,
    });
  }
  return files;
}

/** Media bytes from `POST /chat/getBase64FromMediaMessage/{instance}`. */
export function mediaFromResponse(body: unknown): { data: Buffer; mimeType: string | null } {
  const res = obj(body);
  const nested = obj(res?.base64);
  const base64 = str(res?.base64) ?? str(nested?.base64);
  if (!base64) throw new Error('Evolution returned no media');
  return {
    data: Buffer.from(base64.replace(/^data:[^,]*,/, ''), 'base64'),
    mimeType: str(res?.mimetype) ?? str(nested?.mimetype),
  };
}
