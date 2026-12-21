export const EMAIL_SENDER = Symbol('EMAIL_SENDER');

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  messageId?: string;
};

export interface EmailSender {
  send(email: OutgoingEmail): Promise<void>;
}
