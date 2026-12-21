import { Inject, Injectable } from '@nestjs/common';
import { EMAIL_SENDER, EmailSender } from '../ports/email-sender';

@Injectable()
export class SendPortfolioGainEmail {
  constructor(@Inject(EMAIL_SENDER) private readonly emailSender: EmailSender) {}

  execute(input: {
    to: string;
    thresholdPercent: number;
    gainEur: number;
    gainPercent: number;
    currency: 'EUR' | 'USD';
    eurUsdRate?: number;
    messageId?: string;
  }) {
    const percentage = input.gainPercent.toFixed(2);
    const threshold = input.thresholdPercent.toFixed(2);
    const currency = input.currency === 'USD' && Number.isFinite(input.eurUsdRate) ? 'USD' : 'EUR';
    const gain = new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency,
    }).format(input.gainEur * (currency === 'USD' ? input.eurUsdRate! : 1));
    const subject = `Cryptolio: portfolio return crossed ${threshold}%`;
    const text = [
      'Your Cryptolio portfolio crossed your configured return threshold.',
      `Current return: ${percentage}% (threshold: ${threshold}%).`,
      `Estimated gain: ${gain}.`,
      'This estimate uses the latest available market quotes.',
    ].join('\n');
    const html = `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#18181b"><h2>Portfolio return threshold reached</h2><p>Your portfolio crossed your configured return threshold.</p><p><strong>Current return:</strong> ${percentage}% (threshold: ${threshold}%)<br><strong>Estimated gain:</strong> ${gain}</p><p style="color:#71717a;font-size:12px">This estimate uses the latest available market quotes.</p></div>`;
    return this.emailSender.send({
      to: input.to,
      subject,
      text,
      html,
      ...(input.messageId ? { messageId: input.messageId } : {}),
    });
  }
}
