import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode } from '@s2t/shared';

/** HTTP error carrying a stable `code` the web app translates. */
export class AppException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCode,
    readonly details?: unknown,
  ) {
    super({ code, details }, status);
  }
}

export const notFound = (resource: string) =>
  new AppException(HttpStatus.NOT_FOUND, 'NOT_FOUND', { resource });

export const conflict = (code: ErrorCode, details?: unknown) =>
  new AppException(HttpStatus.CONFLICT, code, details);

export const unprocessable = (code: ErrorCode, details?: unknown) =>
  new AppException(HttpStatus.UNPROCESSABLE_ENTITY, code, details);
