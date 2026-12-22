import { useState } from 'react';
import { Mail } from 'lucide-react';
import { useI18n } from '@/i18n/context';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';

export function SendOperationEmailDialog({
  open,
  onOpenChange,
  operationId,
  operationDescription,
  userEmail,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  operationId: string;
  operationDescription: string;
  userEmail: string;
}) {
  const { t, language } = useI18n();
  const [recipient, setRecipient] = useState(userEmail);
  const [attachPdf, setAttachPdf] = useState(false);
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (sending) return;
    setSending(true);
    try {
      const response = await fetch(`/api/operations/${operationId}/email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(recipient.trim() ? { recipient: recipient.trim() } : {}),
          attachPdf,
          language,
        }),
      });
      if (!response.ok) throw new Error('OPERATION_EMAIL_SEND_FAILED');
      toast.success(t('operation.emailSent'));
      onOpenChange(false);
    } catch {
      toast.error(t('operation.emailSendFailed'));
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!sending) onOpenChange(nextOpen);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('operation.emailDialogTitle')}</DialogTitle>
          <DialogDescription>{operationDescription}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="operation-email-recipient">{t('operation.emailRecipient')}</Label>
          <Input
            id="operation-email-recipient"
            type="email"
            maxLength={254}
            value={recipient}
            onChange={(event) => setRecipient(event.target.value)}
            placeholder={userEmail}
            autoComplete="email"
          />
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div className="space-y-1">
            <Label htmlFor="operation-email-attach-pdf" className="cursor-pointer">
              {t('operation.emailAttachPdf')}
            </Label>
            <p className="text-xs text-muted-foreground">
              {t('operation.emailAttachPdfDescription')}
            </p>
          </div>
          <Switch
            id="operation-email-attach-pdf"
            checked={attachPdf}
            onCheckedChange={setAttachPdf}
            disabled={sending}
            aria-label={t('operation.emailAttachPdf')}
          />
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={sending}
            onClick={() => onOpenChange(false)}
          >
            {t('operation.cancel')}
          </Button>
          <Button type="button" disabled={sending} onClick={() => void send()}>
            <Mail className="size-4" />
            {sending ? t('operation.emailSending') : t('operation.emailSend')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
