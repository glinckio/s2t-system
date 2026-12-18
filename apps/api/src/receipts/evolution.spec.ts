import { describe, expect, it } from 'vitest';
import { incomingFiles, mediaFromResponse } from './evolution.js';

const upsert = (data: unknown, event = 'messages.upsert') => ({ event, instance: 'aulas', data });

const image = (over: Record<string, unknown> = {}, key: Record<string, unknown> = {}) => ({
  key: { remoteJid: '5551999998888@s.whatsapp.net', fromMe: false, id: 'MSG1', ...key },
  pushName: 'Pedro',
  messageTimestamp: 1_765_000_000,
  message: { imageMessage: { mimetype: 'image/jpeg', caption: 'mensalidade' } },
  ...over,
});

describe('incomingFiles', () => {
  it('keeps images and PDFs from private chats', () => {
    const pdf = image(
      {
        message: { documentMessage: { mimetype: 'application/pdf', fileName: 'comprovante.pdf' } },
      },
      { id: 'MSG2' },
    );
    const files = incomingFiles(upsert([image(), pdf]));
    expect(files).toHaveLength(2);
    expect(files[0]).toMatchObject({
      messageId: 'MSG1',
      senderPhone: '5551999998888',
      senderName: 'Pedro',
      text: 'mensalidade',
      mimeType: 'image/jpeg',
      receivedAt: new Date(1_765_000_000_000),
    });
    expect(files[1]).toMatchObject({ mimeType: 'application/pdf', text: 'comprovante.pdf' });
  });

  it('accepts the event in upper case and a single item or a messages list', () => {
    expect(incomingFiles(upsert(image(), 'MESSAGES_UPSERT'))).toHaveLength(1);
    expect(incomingFiles(upsert({ messages: [image()] }))).toHaveLength(1);
  });

  it('unwraps documents sent with a caption', () => {
    const item = image({
      message: {
        documentWithCaptionMessage: {
          message: {
            documentMessage: { mimetype: 'application/pdf; charset=binary', caption: 'pix' },
          },
        },
      },
    });
    expect(incomingFiles(upsert(item))[0]).toMatchObject({
      mimeType: 'application/pdf',
      text: 'pix',
    });
  });

  it('uses the alternate JID when the chat id is a LID', () => {
    const item = image(
      {},
      { remoteJid: '123456@lid', remoteJidAlt: '5548988887777@s.whatsapp.net' },
    );
    expect(incomingFiles(upsert(item))[0]?.senderPhone).toBe('5548988887777');
  });

  it('drops groups, status, own messages, LIDs without phone, text and other media', () => {
    const dropped = [
      image({}, { remoteJid: '1203630@g.us' }),
      image({}, { remoteJid: 'status@broadcast' }),
      image({}, { fromMe: true }),
      image({}, { remoteJid: '123456@lid' }),
      image({}, { id: undefined }),
      image({ message: { conversation: 'oi' } }),
      image({ message: { audioMessage: { mimetype: 'audio/ogg' } } }),
      image({ message: { imageMessage: { mimetype: 'image/gif' } } }),
    ];
    expect(incomingFiles(upsert(dropped))).toEqual([]);
    expect(incomingFiles(upsert(image(), 'messages.update'))).toEqual([]);
    expect(incomingFiles(null)).toEqual([]);
    expect(incomingFiles(upsert('nope'))).toEqual([]);
  });

  it('falls back to now without a timestamp', () => {
    const before = Date.now();
    const [file] = incomingFiles(upsert(image({ messageTimestamp: undefined })));
    expect(file!.receivedAt.getTime()).toBeGreaterThanOrEqual(before);
  });
});

describe('mediaFromResponse', () => {
  it('reads flat, nested and data-URL base64', () => {
    const b64 = Buffer.from('hello').toString('base64');
    expect(mediaFromResponse({ base64: b64, mimetype: 'image/png' })).toEqual({
      data: Buffer.from('hello'),
      mimeType: 'image/png',
    });
    expect(mediaFromResponse({ base64: { base64: `data:image/png;base64,${b64}` } }).data).toEqual(
      Buffer.from('hello'),
    );
  });

  it('fails without media', () => {
    expect(() => mediaFromResponse({})).toThrow();
  });
});
