import { Body, Controller, Global, Module, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  PresignDocumentRequest,
  PresignUploadRequest,
  type PresignUploadResponse,
} from '@s2t/shared';
import { Public, Roles } from '../common/decorators.js';
import { StorageService } from './storage.service.js';

@Controller('uploads')
export class UploadsController {
  constructor(private readonly storage: StorageService) {}

  /** Public: the registration form uploads player photos and crests before the team exists. */
  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Post('presign')
  presign(
    @Body({ schema: PresignUploadRequest }) body: PresignUploadRequest,
  ): Promise<PresignUploadResponse> {
    return this.storage.presign(body);
  }

  /** Admin only: PDFs such as the tournament rulebook (never from the public form). */
  @Roles('ADMIN')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Post('presign-document')
  presignDocument(
    @Body({ schema: PresignDocumentRequest }) body: PresignDocumentRequest,
  ): Promise<PresignUploadResponse> {
    return this.storage.presignDocument(body);
  }
}

@Global()
@Module({
  controllers: [UploadsController],
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
