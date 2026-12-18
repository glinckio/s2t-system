import { Global, Module } from '@nestjs/common';
import { MailModule } from '@nestjs/mail';
import { DynamicMailTransport } from './dynamic-mail.transport.js';
import { MailConfigStore } from './mail-config.store.js';
import { MessagingController } from './messaging.controller.js';
import { WhatsAppService } from './whatsapp.service.js';

/** Holds the e-mail settings store, shared with the mail transport. */
@Module({ providers: [MailConfigStore], exports: [MailConfigStore] })
export class MailConfigModule {}

/**
 * Outgoing messages: WhatsApp (Evolution) and e-mail (`Mailer` from @nestjs/mail, through
 * the sender configured on the admin screen).
 */
@Global()
@Module({
  imports: [
    MailConfigModule,
    MailModule.forRootAsync({
      transport: DynamicMailTransport,
      imports: [MailConfigModule],
      // One retry: a wrong password will not fix itself, and senders run in the background.
      useFactory: () => ({ retry: 2 }),
    }),
  ],
  controllers: [MessagingController],
  providers: [WhatsAppService],
  exports: [WhatsAppService, MailConfigModule],
})
export class MessagingModule {}
