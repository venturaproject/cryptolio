import type { Dispatch, SetStateAction } from 'react';
import { Pencil } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

export type OperationTypeOption = {
  code: string;
  name: string;
  effect: 'BUY' | 'SELL';
  color: string | null;
  ownerId: string | null;
  isDefault: boolean;
};

export type OperationTypeDraft = {
  name: string;
  effect: 'BUY' | 'SELL';
  color: string;
};

export function OperationTypeManagerDialog({
  open,
  onOpenChange,
  types,
  editingType,
  typeDraft,
  setTypeDraft,
  onSave,
  onEdit,
  onCancelEdit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  types: OperationTypeOption[];
  editingType: OperationTypeOption | null;
  typeDraft: OperationTypeDraft;
  setTypeDraft: Dispatch<SetStateAction<OperationTypeDraft>>;
  onSave: () => void;
  onEdit: (type: OperationTypeOption) => void;
  onCancelEdit: () => void;
}) {
  const { t } = useI18n();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-h-[85vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{t('operation.typesTitle')}</DialogTitle>
          <DialogDescription>{t('operation.typesDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="grid gap-4 rounded-md border p-4 lg:grid-cols-[minmax(0,1fr)_minmax(14rem,0.8fr)_7rem_auto] lg:items-end">
            <label className="grid gap-2 text-sm font-medium">
              {t('operation.typeName')}
              <input
                className="h-10 rounded-md border border-input bg-background px-3 font-normal"
                maxLength={80}
                value={typeDraft.name}
                onChange={(event) => setTypeDraft({ ...typeDraft, name: event.target.value })}
              />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              {t('operation.typeEffect')}
              <Select
                value={typeDraft.effect}
                onValueChange={(effect: 'BUY' | 'SELL') =>
                  setTypeDraft({
                    ...typeDraft,
                    effect,
                    color: typeDraft.color || (effect === 'BUY' ? '#16a34a' : '#dc2626'),
                  })
                }
              >
                <SelectTrigger className="font-normal">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BUY">{t('operation.effectBuy')}</SelectItem>
                  <SelectItem value="SELL">{t('operation.effectSell')}</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              {t('operation.badgeColor')}
              <input
                className="h-10 w-full cursor-pointer rounded-md border border-input bg-background p-1"
                type="color"
                value={typeDraft.color}
                aria-label={t('operation.badgeColor')}
                onChange={(event) => setTypeDraft({ ...typeDraft, color: event.target.value })}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={!typeDraft.name.trim()} onClick={onSave}>
                {editingType ? t('operation.saveType') : t('operation.createType')}
              </Button>
              {editingType && (
                <Button type="button" variant="outline" onClick={onCancelEdit}>
                  {t('operation.cancel')}
                </Button>
              )}
            </div>
          </div>
          <div className="divide-y rounded-md border">
            {types.map((type) => {
              const color = type.color ?? (type.effect === 'BUY' ? '#16a34a' : '#dc2626');
              return (
                <div key={type.code} className="flex items-center gap-3 p-3">
                  <span className="size-3 rounded-full border" style={{ backgroundColor: color }} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{type.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {t(type.effect === 'BUY' ? 'operation.effectBuy' : 'operation.effectSell')}
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(type)}>
                    <Pencil className="size-4" />
                    {t('operation.editType')}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
