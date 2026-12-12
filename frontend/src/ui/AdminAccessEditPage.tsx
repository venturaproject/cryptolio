import { useState, type FormEvent } from 'react';
import { ChevronLeft, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '../i18n/context';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

type Permission = { id: string; name: string; description: string };
type RecordData = {
  id: string;
  name: string;
  description: string;
  permissions?: Permission[];
};

export function AdminAccessEditPage({
  resource,
  record,
  permissions,
  onCancel,
  onSaved,
}: {
  resource: 'roles' | 'permissions';
  record: RecordData | null;
  permissions: Permission[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const isRole = resource === 'roles';
  const [name, setName] = useState(record?.name ?? '');
  const [description, setDescription] = useState(record?.description ?? '');
  const [selectedPermissions, setSelectedPermissions] = useState(
    record?.permissions?.map((permission) => permission.id) ?? [],
  );
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(`/api/v1/admin/${resource}${record ? `/${record.id}` : ''}`, {
        method: record ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description,
          ...(isRole ? { permissions: selectedPermissions } : {}),
        }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          message?: string | string[];
        };
        const code = Array.isArray(payload.message) ? payload.message[0] : payload.message;
        throw new Error(
          code && code.startsWith('ADMIN_')
            ? t(`admin.error.${code.slice(6).toLowerCase()}` as never)
            : t('admin.requestError'),
        );
      }
      toast.success(
        t(
          `admin.${isRole ? (record ? 'roleUpdated' : 'roleCreated') : record ? 'permissionUpdated' : 'permissionCreated'}` as never,
        ),
      );
      onSaved();
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : t('admin.requestError'));
    } finally {
      setBusy(false);
    }
  }

  const title = isRole ? t('admin.rolesTitle') : t('admin.permissionsTitle');
  const descriptionKey = isRole ? 'admin.rolesDescription' : 'admin.permissionsDescription';

  return (
    <form onSubmit={(event) => void save(event)} className="grid flex-1 items-start gap-4 md:gap-8">
      <div className="grid flex-1 auto-rows-max gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8 shrink-0"
            onClick={onCancel}
            aria-label={t('admin.back')}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold tracking-tight">
              {t(record ? 'admin.edit' : isRole ? 'admin.addRole' : 'admin.addPermission')}
            </h1>
            <p className="truncate text-sm text-muted-foreground">{title}</p>
          </div>
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
              {t('admin.cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {busy ? t('admin.saving') : t('admin.saveChanges')}
            </Button>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_350px] lg:gap-8">
          <Card>
            <CardHeader>
              <CardTitle>{title}</CardTitle>
              <CardDescription>{t(descriptionKey as never)}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <div className="grid gap-3">
                <Label htmlFor="access-name">
                  {isRole ? t('admin.role') : t('admin.permissionName')}
                </Label>
                <Input
                  id="access-name"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={isRole ? 'analyst' : 'users.read'}
                />
              </div>
              <div className="grid gap-3">
                <Label htmlFor="access-description">{t('admin.description')}</Label>
                <textarea
                  id="access-description"
                  rows={4}
                  maxLength={500}
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </div>
            </CardContent>
          </Card>
          <div className="grid auto-rows-max items-start gap-4 lg:gap-8">
            {isRole ? (
              <Card>
                <CardHeader>
                  <CardTitle>{t('admin.assignedPermissions')}</CardTitle>
                  <CardDescription>{t('admin.rolesDescription')}</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3">
                  {permissions.map((permission) => (
                    <label className="flex cursor-pointer items-start gap-3" key={permission.id}>
                      <input
                        type="checkbox"
                        className="mt-1 accent-primary"
                        checked={selectedPermissions.includes(permission.id)}
                        onChange={(event) =>
                          setSelectedPermissions((current) =>
                            event.target.checked
                              ? [...current, permission.id]
                              : current.filter((id) => id !== permission.id),
                          )
                        }
                      />
                      <span className="grid gap-1">
                        <span className="font-medium">{permission.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {permission.description || '—'}
                        </span>
                      </span>
                    </label>
                  ))}
                  {permissions.length === 0 && (
                    <p className="text-sm text-muted-foreground">{t('admin.noPermissions')}</p>
                  )}
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>{t('admin.permissionName')}</CardTitle>
                </CardHeader>
                <CardContent className="flex items-start gap-3 text-sm text-muted-foreground">
                  <ShieldCheck className="size-5" />
                  <p>{t('admin.permissionsDescription')}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
        <div className="flex gap-2 md:hidden">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onCancel}
            disabled={busy}
          >
            {t('admin.cancel')}
          </Button>
          <Button type="submit" className="flex-1" disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy ? t('admin.saving') : t('admin.saveChanges')}
          </Button>
        </div>
      </div>
    </form>
  );
}
