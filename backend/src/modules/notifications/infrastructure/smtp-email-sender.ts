import { Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { EmailSender, OutgoingEmail } from '../application/ports/email-sender';

@Injectable()
export class SmtpEmailSender implements EmailSender {
  async send(email: OutgoingEmail) {
    const host = process.env.SMTP_HOST?.trim();
    const from = process.env.SMTP_FROM?.trim();
    const port = Number(process.env.SMTP_PORT ?? 587);
    if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('SMTP_CONFIGURATION_INCOMPLETE');
    }

    const username = process.env.SMTP_USERNAME?.trim();
    const password = process.env.SMTP_PASSWORD;
    const localMailpit =
      port === 1025 && ['localhost', '127.0.0.1', 'mailpit'].includes(host.toLowerCase());
    if ((!username && !localMailpit) || Boolean(username) !== Boolean(password)) {
      throw new Error('SMTP_CONFIGURATION_INCOMPLETE');
    }
    const transport = createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port === 587,
      ...(username && password ? { auth: { user: username, pass: password } } : {}),
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });

    try {
      await transport.sendMail({
        ...(email.messageId ? { messageId: email.messageId } : {}),
        from: {
          name: process.env.SMTP_FROM_NAME?.trim() || 'Cryptolio',
          address: from,
        },
        to: email.to,
        subject: email.subject,
        text: email.text,
        html: email.html,
        ...(email.attachments
          ? {
              attachments: email.attachments.map((attachment) => ({
                ...attachment,
                content: Buffer.from(attachment.content),
              })),
            }
          : {}),
      });
    } finally {
      transport.close();
    }
  }
}
