import { Controller, Get, Param } from '@nestjs/common';
import { PostalCode, type PostalCodeLookupResponse } from '@s2t/shared';
import { Roles } from '../common/decorators.js';
import { PostalCodesService } from './postal-codes.service.js';

@Roles('ADMIN')
@Controller('postal-codes')
export class PostalCodesController {
  constructor(private readonly postalCodes: PostalCodesService) {}

  /** Fills the tournament address from its CEP (organizer form). */
  @Get(':code')
  lookup(@Param('code', { schema: PostalCode }) code: string): Promise<PostalCodeLookupResponse> {
    return this.postalCodes.lookup(code);
  }
}
