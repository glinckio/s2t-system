import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { DomainError } from '@s2t/domain';
import { type ApiError, type ErrorCode } from '@s2t/shared';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';
import { AppException } from './app-exception.js';

const DOMAIN_STATUS: Partial<Record<ErrorCode, HttpStatus>> = {
  VERSION_CONFLICT: HttpStatus.CONFLICT,
  MATCH_INVALID_TRANSITION: HttpStatus.CONFLICT,
  TOURNAMENT_INVALID_TRANSITION: HttpStatus.CONFLICT,
  MATCH_ALREADY_FINISHED: HttpStatus.CONFLICT,
};

const HTTP_CODE: Partial<Record<number, ErrorCode>> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  429: 'RATE_LIMITED',
};

/**
 * Single error format for every response: { statusCode, code, message, details }.
 * Domain errors become 422 (or 409 for state conflicts); unknown errors are logged and hidden.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = this.toApiError(exception);
    response.status(body.statusCode).json(body);
  }

  private toApiError(exception: unknown): ApiError {
    if (exception instanceof DomainError) {
      const statusCode = DOMAIN_STATUS[exception.code] ?? HttpStatus.UNPROCESSABLE_ENTITY;
      return {
        statusCode,
        code: exception.code,
        message: exception.code,
        details: exception.details,
      };
    }

    if (exception instanceof AppException) {
      return {
        statusCode: exception.getStatus(),
        code: exception.code,
        message: exception.code,
        details: exception.details,
      };
    }

    if (exception instanceof ThrottlerException) {
      return { statusCode: 429, code: 'RATE_LIMITED', message: 'RATE_LIMITED' };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const res = exception.getResponse();
      const messages =
        typeof res === 'object' && res !== null && 'message' in res
          ? (res as { message: unknown }).message
          : exception.message;
      return {
        statusCode,
        code: HTTP_CODE[statusCode] ?? 'INTERNAL_ERROR',
        message: Array.isArray(messages) ? 'Validation failed' : String(messages),
        details: Array.isArray(messages) ? messages : undefined,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError && exception.code === 'P2025') {
      return { statusCode: 404, code: 'NOT_FOUND', message: 'NOT_FOUND' };
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    Sentry.captureException(exception); // no-op when Sentry is off
    return { statusCode: 500, code: 'INTERNAL_ERROR', message: 'Internal server error' };
  }
}
