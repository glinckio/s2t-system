import { Injectable } from '@nestjs/common';
import {
  MailError,
  type MailMessage,
  MailTransport,
  type MailTransportResult,
  type MailTransportSendOptions,
} from '@nestjs/mail';
import { AppException } from '../common/app-exception.js';
import { MailConfigStore } from './mail-config.store.js';

/** Delivers through whatever the organizer configured on the admin screen. */
@Injectable()
export class DynamicMailTransport extends MailTransport {
  constructor(private readonly store: MailConfigStore) {
    super();
  }

  async send(
    message: MailMessage,
    options: MailTransportSendOptions,
  ): Promise<MailTransportResult> {
    let transport: MailTransport;
    try {
      transport = await this.store.transport();
    } catch (error) {
      if (error instanceof AppException) {
        throw new MailError('E-mail is not configured', { permanent: true, cause: error });
      }
      throw error;
    }
    return transport.send(message, options);
  }
}
