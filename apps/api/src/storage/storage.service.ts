import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  PutBucketPolicyCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import {
  MAX_DOCUMENT_BYTES,
  MAX_UPLOAD_BYTES,
  type PresignDocumentRequest,
  type PresignUploadRequest,
  type PresignUploadResponse,
} from '@s2t/shared';
import { unprocessable } from '../common/app-exception.js';
import { ENV, type Env } from '../config/env.js';

const EXTENSIONS: Record<PresignUploadRequest['contentType'], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** Presigned POST lifetime: enough for a slow mobile upload. */
const PRESIGN_EXPIRES_SECONDS = 5 * 60;

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  /** Server-side reads/writes (private files); same as `client` unless S3_INTERNAL_ENDPOINT. */
  private readonly internal: S3Client;

  constructor(@Inject(ENV) private readonly env: Env) {
    const options = (endpoint: string | undefined) =>
      new S3Client({
        region: env.S3_REGION,
        endpoint,
        forcePathStyle: env.S3_FORCE_PATH_STYLE,
        credentials: {
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        },
      });
    this.client = options(env.S3_ENDPOINT);
    this.internal = env.S3_INTERNAL_ENDPOINT ? options(env.S3_INTERNAL_ENDPOINT) : this.client;
  }

  async onModuleInit(): Promise<void> {
    if (this.env.S3_CREATE_BUCKET) await this.ensureDevBucket();
  }

  /**
   * Browser uploads directly to the bucket. The policy enforces content type and
   * size (1 byte .. 5 MB), so the API never streams files.
   */
  presign(input: PresignUploadRequest): Promise<PresignUploadResponse> {
    return this.presignKey(
      input.kind,
      EXTENSIONS[input.contentType],
      input.contentType,
      MAX_UPLOAD_BYTES,
    );
  }

  /** Admin-only PDFs (tournament rulebook): up to 10 MB. */
  presignDocument(input: PresignDocumentRequest): Promise<PresignUploadResponse> {
    return this.presignKey(input.kind, 'pdf', input.contentType, MAX_DOCUMENT_BYTES);
  }

  private async presignKey(
    kind: string,
    extension: string,
    contentType: string,
    maxBytes: number,
  ): Promise<PresignUploadResponse> {
    const key = `${kind}/${new Date().getUTCFullYear()}/${randomUUID()}.${extension}`;
    const { url, fields } = await createPresignedPost(this.client, {
      Bucket: this.env.S3_BUCKET,
      Key: key,
      Conditions: [
        ['content-length-range', 1, maxBytes],
        ['eq', '$Content-Type', contentType],
      ],
      Fields: { 'Content-Type': contentType },
      Expires: PRESIGN_EXPIRES_SECONDS,
    });
    return { url, fields, publicUrl: `${this.env.S3_PUBLIC_URL}/${key}`, maxBytes };
  }

  /** Only images stored in our bucket may be referenced (prevents hotlinking arbitrary URLs). */
  assertOwnedUrl(url: string | null | undefined): void {
    if (url == null) return;
    const prefix = `${this.env.S3_PUBLIC_URL}/`;
    const path = url.startsWith(prefix) ? url.slice(prefix.length) : null;
    if (!path || path.includes('..') || !/^[a-z-]+\/\d{4}\/[\w-]+\.(jpg|png|webp)$/.test(path)) {
      throw unprocessable('IMAGE_URL_NOT_ALLOWED', { url });
    }
  }

  /** Only PDFs uploaded through presignDocument may be referenced. */
  assertOwnedDocumentUrl(url: string | null | undefined): void {
    if (url == null) return;
    const prefix = `${this.env.S3_PUBLIC_URL}/`;
    const path = url.startsWith(prefix) ? url.slice(prefix.length) : null;
    if (!path || path.includes('..') || !/^tournament-rulebook\/\d{4}\/[\w-]+\.pdf$/.test(path)) {
      throw unprocessable('DOCUMENT_URL_NOT_ALLOWED', { url });
    }
  }

  /**
   * Stores a file written by the API itself (e.g. WhatsApp receipts) under an unguessable
   * key. These are read back only through admin endpoints, never linked publicly.
   */
  async putFile(prefix: string, body: Buffer, contentType: string): Promise<string> {
    const extension =
      contentType === 'application/pdf' ? 'pdf' : (contentType.split('/')[1] ?? 'bin');
    const key = `${prefix}/${new Date().getUTCFullYear()}/${randomUUID()}.${extension}`;
    await this.internal.send(
      new PutObjectCommand({
        Bucket: this.env.S3_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    return key;
  }

  /** Reads a file stored with putFile. */
  async getFile(key: string): Promise<Buffer> {
    const res = await this.internal.send(
      new GetObjectCommand({ Bucket: this.env.S3_BUCKET, Key: key }),
    );
    if (!res.Body) throw new Error(`empty object ${key}`);
    return Buffer.from(await res.Body.transformToByteArray());
  }

  private async ensureDevBucket(): Promise<void> {
    const Bucket = this.env.S3_BUCKET;
    try {
      await this.client.send(new HeadBucketCommand({ Bucket }));
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket }));
      this.logger.log(`Created bucket ${Bucket}`);
    }
    const policy = {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: ['*'] },
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${Bucket}/*`],
        },
      ],
    };
    await this.client.send(new PutBucketPolicyCommand({ Bucket, Policy: JSON.stringify(policy) }));
  }
}
