import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { PostalCodeLookupResponse } from '@s2t/shared';
import cep from 'cep-promise';
import { AppException, notFound } from '../common/app-exception.js';

/** Max wait per provider (Correios, ViaCEP, WideNet, BrasilAPI race in parallel). */
const TIMEOUT_MS = 6000;

interface LookupError {
  type?: string;
  errors?: { service?: string; message?: string }[];
}

/**
 * Address of a Brazilian CEP through cep-promise (free, no key): every provider is asked at
 * once and the fastest answer wins, so one provider being down does not block the form.
 */
@Injectable()
export class PostalCodesService {
  private readonly logger = new Logger(PostalCodesService.name);

  async lookup(postalCode: string): Promise<PostalCodeLookupResponse> {
    try {
      const found = await cep(postalCode, { timeout: TIMEOUT_MS });
      return {
        postalCode: found.cep,
        street: found.street ?? '',
        district: found.neighborhood ?? '',
        city: found.city ?? '',
        state: found.state ?? '',
      };
    } catch (error) {
      const failure = error as LookupError;
      const messages = (failure.errors ?? []).map((e) => `${e.service}: ${e.message}`);
      // A provider saying "not found" means the CEP does not exist; only network/parse errors
      // everywhere mean the lookup itself is unavailable.
      if (failure.type === 'service_error' && messages.some((m) => /não encontrado/i.test(m))) {
        throw notFound('postal-code');
      }
      this.logger.warn(`CEP lookup failed for ${postalCode}: ${messages.join(' | ')}`);
      throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, 'POSTAL_CODE_LOOKUP_FAILED');
    }
  }
}
