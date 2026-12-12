import { useState, type FormEvent } from 'react';
import { ChevronLeft, KeyRound, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '../i18n/context';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';

type UserRecord = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  avatar: string | null;
  roles: string[];
  createdAt: string;
};
type RoleRecord = { id: string; name: string; description: string; permissions: unknown[] };

export function AdminUserEditPage({
  user,
  roles,
  onCancel,
  onSaved,
}: {
  user: UserRecord;
  roles: RoleRecord[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { t, language } = useI18n();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [role, setRole] = useState(user.roles[0] ?? '');
  const [active, setActive] = useState(user.active);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(`/api/v1/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, role, active, ...(password ? { password } : {}) }),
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
      toast.success(t('admin.userUpdated'));
      onSaved();
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : t('admin.requestError'));
    } finally {
      setBusy(false);
    }
  }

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
            <h1 className="truncate text-xl font-semibold tracking-tight">{t('admin.editUser')}</h1>
            <p className="truncate text-sm text-muted-foreground">{user.name}</p>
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
          <div className="grid auto-rows-max items-start gap-4 lg:gap-8">
            <Card>
              <CardHeader>
                <CardTitle>{t('admin.userDetails')}</CardTitle>
                <CardDescription>{t('admin.updateUserInfo')}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-6">
                <div className="grid gap-3">
                  <Label htmlFor="edit-user-name">{t('admin.name')}</Label>
                  <Input
                    id="edit-user-name"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="edit-user-email">{t('admin.email')}</Label>
                  <Input
                    id="edit-user-email"
                    required
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="edit-user-password">{t('admin.newPassword')}</Label>
                  <div className="flex gap-2">
                    <Input
                      id="edit-user-password"
                      type="password"
                      minLength={16}
                      maxLength={72}
                      autoComplete="new-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={t('admin.leaveBlankPassword')}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={t('admin.newPassword')}
                      onClick={() => setPassword(`${crypto.randomUUID()}A9!`)}
                    >
                      <KeyRound className="size-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t('admin.accountStatus')}</CardTitle>
                <CardDescription>{t('admin.accountStatusDescription')}</CardDescription>
              </CardHeader>
              <CardContent>
                <Select
                  value={active ? 'active' : 'inactive'}
                  onValueChange={(value) => setActive(value === 'active')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">{t('admin.active')}</SelectItem>
                    <SelectItem value="inactive">{t('admin.inactive')}</SelectItem>
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>
          </div>
          <div className="grid auto-rows-max items-start gap-4 lg:gap-8">
            <Card>
              <CardHeader>
                <CardTitle>{t('admin.rolesTitle')}</CardTitle>
                <CardDescription>{t('admin.assignRole')}</CardDescription>
              </CardHeader>
              <CardContent>
                <Select value={role} onValueChange={setRole}>
                  <SelectTrigger>
                    <SelectValue placeholder={t('admin.selectRole')} />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((item) => (
                      <SelectItem key={item.id} value={item.name}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t('admin.userInformation')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="flex items-center gap-3">
                  <Avatar className="size-10 rounded-md">
                    <AvatarImage src={user.avatar ?? undefined} alt={name} />
                    <AvatarFallback className="rounded-md">
                      {name.slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="font-medium">{name}</p>
                    <p className="truncate text-muted-foreground">{email}</p>
                  </div>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('admin.userId')}</p>
                  <p className="break-all font-medium">{user.id}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('admin.createdAt')}</p>
                  <p className="font-medium">
                    {new Date(user.createdAt).toLocaleDateString(
                      language === 'es' ? 'es-ES' : 'en-US',
                      { year: 'numeric', month: 'long', day: 'numeric' },
                    )}
                  </p>
                </div>
              </CardContent>
            </Card>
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
            {t('admin.saveChanges')}
          </Button>
        </div>
      </div>
    </form>
  );
}
