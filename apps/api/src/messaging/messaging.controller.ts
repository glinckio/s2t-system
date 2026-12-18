import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import {
  MailSettingsRequest,
  MailTestRequest,
  WhatsAppConnectRequest,
  WhatsAppTestRequest,
} from '@s2t/shared';
import { AppException } from '../common/app-exception.js';
import { Roles } from '../common/decorators.js';
import { MailConfigStore, mailNotConfigured } from './mail-config.store.js';
import { WhatsAppService } from './whatsapp.service.js';

/** Admin screens that link the organizer's WhatsApp and set the e-mail sender. */
@Roles('ADMIN')
@Controller('settings')
export class MessagingController {
  constructor(
    private readonly whatsapp: WhatsAppService,
    private readonly mail: MailConfigStore,
    private readonly mailer: Mailer,
  ) {}

  @Get('whatsapp')
  whatsappStatus() {
    return this.whatsapp.status();
  }

  /** Returns a QR code (and pairing code) to link the phone. */
  @Post('whatsapp/connect')
  @HttpCode(200)
  connect(@Body({ schema: WhatsAppConnectRequest }) body: WhatsAppConnectRequest) {
    return this.whatsapp.connect(body.number);
  }

  @Post('whatsapp/logout')
  @HttpCode(204)
  logout() {
    return this.whatsapp.logout();
  }

  @Post('whatsapp/test')
  @HttpCode(204)
  async testWhatsApp(@Body({ schema: WhatsAppTestRequest }) body: WhatsAppTestRequest) {
    try {
      await this.whatsapp.sendText(
        body.phone,
        'Teste do S2T: o WhatsApp está conectado e pronto para enviar os Pix. ✅',
      );
    } catch {
      throw new AppException(HttpStatus.BAD_GATEWAY, 'WHATSAPP_SEND_FAILED');
    }
  }

  @Get('mail')
  mailSettings() {
    return this.mail.view();
  }

  @Put('mail')
  saveMail(@Body({ schema: MailSettingsRequest }) body: MailSettingsRequest) {
    return this.mail.save(body);
  }

  /** Sends a test e-mail with the saved settings (even while turned off). */
  @Post('mail/test')
  @HttpCode(204)
  async testMail(@Body({ schema: MailTestRequest }) body: MailTestRequest) {
    if (!(await this.mail.view()).ready) throw mailNotConfigured();
    try {
      await this.mailer.send({
        to: body.to,
        ...(await this.mail.sender()),
        subject: 'Teste de e-mail do S2T',
        text: 'Funcionou! Os atletas vão receber o código Pix da inscrição por este endereço.',
      });
    } catch {
      throw new AppException(HttpStatus.BAD_GATEWAY, 'MAIL_SEND_FAILED');
    }
  }
}
