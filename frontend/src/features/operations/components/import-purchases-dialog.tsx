import { useState, type DragEvent } from 'react';
import { Download, FileUp, Upload, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/context';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';

type PreviewRow = {
  line: number;
  date: string;
  symbol: string;
  quantity: string;
  unitPriceEur: string;
  feeEur: string;
  notes: string;
  errors: string[];
  duplicate: boolean;
};

type Preview = {
  errors: string[];
  rows: PreviewRow[];
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
};

function downloadCsvTemplate() {
  const blob = new Blob(['date,symbol,quantity,unitPriceEur,feeEur,notes\n'], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'cryptolio-purchases-template.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ImportPurchasesDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  const { t } = useI18n();
  const [csv, setCsv] = useState('');
  const [filename, setFilename] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [includePotentialDuplicates, setIncludePotentialDuplicates] = useState(false);
  const [pending, setPending] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);

  function reset() {
    setCsv('');
    setFilename('');
    setPreview(null);
    setIncludePotentialDuplicates(false);
    setPending(false);
    setDraggingFile(false);
  }

  async function selectFile(file?: File) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      toast.error(t('operation.importCsvOnly'));
      return;
    }
    if (file.size > 150_000) {
      toast.error(t('operation.importCsvTooLarge'));
      return;
    }
    setPending(true);
    setCsv('');
    setPreview(null);
    setFilename(file.name);
    try {
      const contents = await file.text();
      const response = await fetch('/api/operations/import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: contents }),
      });
      if (!response.ok) throw new Error('IMPORT_PREVIEW_FAILED');
      setCsv(contents);
      setPreview((await response.json()) as Preview);
    } catch {
      toast.error(t('operation.importPreviewError'));
    } finally {
      setPending(false);
    }
  }

  async function importCsv() {
    if (!preview || preview.errors.length || preview.invalidCount > 0) return;
    setPending(true);
    try {
      const response = await fetch('/api/operations/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv, includePotentialDuplicates }),
      });
      if (!response.ok) throw new Error('IMPORT_FAILED');
      const result = (await response.json()) as {
        importedCount: number;
        skippedDuplicates: number;
      };
      toast.success(
        t('operation.importSuccess', {
          imported: result.importedCount,
          skipped: result.skippedDuplicates,
        }),
      );
      onImported();
      onOpenChange(false);
      reset();
    } catch {
      toast.error(t('operation.importError'));
    } finally {
      setPending(false);
    }
  }

  const cannotImport =
    pending ||
    !preview ||
    preview.errors.length > 0 ||
    preview.invalidCount > 0 ||
    (preview.validCount === 0 && !(includePotentialDuplicates && preview.duplicateCount > 0));

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) reset();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t('operation.importTitle')}</DialogTitle>
          <DialogDescription>{t('operation.importDescription')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className={`min-w-0 flex-1 rounded-lg border border-dashed p-5 transition-colors ${draggingFile ? 'border-primary bg-primary/5' : 'border-input hover:border-primary/60'}`}
            onDragEnter={(event: DragEvent<HTMLDivElement>) => {
              event.preventDefault();
              setDraggingFile(true);
            }}
            onDragOver={(event: DragEvent<HTMLDivElement>) => event.preventDefault()}
            onDragLeave={(event: DragEvent<HTMLDivElement>) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null))
                setDraggingFile(false);
            }}
            onDrop={(event: DragEvent<HTMLDivElement>) => {
              event.preventDefault();
              setDraggingFile(false);
              void selectFile(event.dataTransfer.files[0]);
            }}
          >
            <input
              id="purchases-csv-file"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={pending}
              onChange={(event) => {
                void selectFile(event.currentTarget.files?.[0]);
                event.currentTarget.value = '';
              }}
            />
            <label
              htmlFor="purchases-csv-file"
              className="flex cursor-pointer flex-col items-center gap-2 text-center"
            >
              <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                {filename ? <FileUp className="size-5" /> : <UploadCloud className="size-5" />}
              </span>
              <span className="text-sm font-medium">
                {filename || t('operation.importDropPrompt')}
              </span>
              <span className="text-xs text-muted-foreground">
                {filename ? t('operation.importReplaceFile') : t('operation.importDropHint')}
              </span>
            </label>
          </div>
          <Button type="button" variant="outline" onClick={downloadCsvTemplate}>
            <Download className="size-4" />
            {t('operation.importDownloadTemplate')}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t('operation.importCsvFormat')}</p>
        {pending && <p className="text-sm text-muted-foreground">{t('operation.importLoading')}</p>}
        {preview?.errors.map((error) => (
          <p key={error} className="text-sm text-destructive">
            {t('operation.importStructureError')}
          </p>
        ))}
        {preview && preview.rows.length > 0 && (
          <>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span>{t('operation.importValidCount', { count: preview.validCount })}</span>
              <span className={preview.invalidCount ? 'text-destructive' : ''}>
                {t('operation.importInvalidCount', { count: preview.invalidCount })}
              </span>
              <span>{t('operation.importDuplicateCount', { count: preview.duplicateCount })}</span>
            </div>
            <div className="max-h-72 overflow-auto rounded-md border">
              <table className="w-full min-w-[900px] text-left text-xs">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    <th className="p-2">{t('operation.importRow')}</th>
                    <th className="p-2">{t('operation.date')}</th>
                    <th className="p-2">{t('operation.asset')}</th>
                    <th className="p-2">{t('operation.quantity')}</th>
                    <th className="p-2">{t('operation.unitPrice')} (EUR)</th>
                    <th className="p-2">{t('operation.fee')} (EUR)</th>
                    <th className="p-2">{t('operation.notes')}</th>
                    <th className="p-2">{t('operation.importStatus')}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={row.line} className="border-t">
                      <td className="p-2">{row.line}</td>
                      <td className="p-2">{row.date}</td>
                      <td className="p-2">{row.symbol}</td>
                      <td className="p-2">{row.quantity}</td>
                      <td className="p-2">{row.unitPriceEur}</td>
                      <td className="p-2">{row.feeEur}</td>
                      <td className="max-w-48 truncate p-2">{row.notes || '—'}</td>
                      <td className="p-2">
                        {row.errors.length
                          ? t('operation.importInvalidRow')
                          : row.duplicate
                            ? t('operation.importDuplicateRow')
                            : t('operation.importReadyRow')}
                        {row.errors.length > 0 && (
                          <small className="block text-destructive">
                            {row.errors
                              .map((error) =>
                                t(
                                  `operation.importFieldError.${error}` as
                                    | 'operation.importFieldError.DATE_INVALID'
                                    | 'operation.importFieldError.SYMBOL_INVALID'
                                    | 'operation.importFieldError.QUANTITY_INVALID'
                                    | 'operation.importFieldError.PRICE_INVALID'
                                    | 'operation.importFieldError.FEE_INVALID'
                                    | 'operation.importFieldError.NOTES_TOO_LONG',
                                ),
                              )
                              .join(', ')}
                          </small>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {preview && preview.duplicateCount > 0 && preview.invalidCount === 0 && (
          <label className="flex items-start gap-2 text-sm">
            <Checkbox
              checked={includePotentialDuplicates}
              onCheckedChange={(checked) => setIncludePotentialDuplicates(checked === true)}
            />
            <span>{t('operation.importIncludeDuplicates')}</span>
          </label>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('operation.cancel')}
          </Button>
          <Button type="button" disabled={cannotImport} onClick={() => void importCsv()}>
            <Upload className="size-4" />
            {t('operation.importAction')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
