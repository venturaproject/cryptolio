import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CircleCheck, CircleX, Copy, KeyRound, Plus, ShieldOff, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '../i18n/context';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Checkbox } from '../components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { ConfirmActionDialog } from '../components/ui/confirm-action-dialog';

const SCOPES = ['assets:read', 'portfolio:read', 'operations:read', 'operations:write'];

type Owner = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  avatar: string | null;
};
type ApiClient = {
  id: string;
  name: string;
  clientId: string;
  owner: Owner | null;
  scopes: string[];
  active: boolean;
  lastUsedAt: string | null;
};
type CreatedCredentials = { clientId: string; secret: string };

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="ml-1 inline-flex items-center text-muted-foreground hover:text-foreground"
      aria-label="Copy"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? <Check className="size-3.5 text-green-500" /> : <Copy className="size-3.5" />}
    </button>
  );
}

export default function AdminApiClientsTab() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [scopes, setScopes] = useState<string[]>([]);
  const [credentials, setCredentials] = useState<CreatedCredentials | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiClient | null>(null);

  const clientsQuery = useQuery({
    queryKey: ['admin', 'api-clients'],
    queryFn: async () => {
      const response = await fetch('/api/v1/admin/api-clients');
      if (!response.ok) throw new Error('API_CLIENTS_LOAD_FAILED');
      const result = (await response.json()) as ApiClient[];
      return result.map((client) => {
        if (!client.owner || client.owner.avatar) return client;
        const cachedAvatar = localStorage.getItem(`crypto-avatar:${client.owner.id}`);
        return cachedAvatar
          ? { ...client, owner: { ...client.owner, avatar: cachedAvatar } }
          : client;
      });
    },
  });
  const usersQuery = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () => {
      const response = await fetch('/api/v1/admin/users');
      if (!response.ok) throw new Error('USERS_LOAD_FAILED');
      const result = (await response.json()) as Owner[];
      return result.map((user) => {
        if (user.avatar) return user;
        const cachedAvatar = localStorage.getItem(`crypto-avatar:${user.id}`);
        return cachedAvatar ? { ...user, avatar: cachedAvatar } : user;
      });
    },
  });
  const clients = clientsQuery.data ?? [];
  const users = (usersQuery.data ?? []).filter((user) => user.active);
  const create = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/v1/admin/api-clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerId, name, scopes }),
      });
      if (!response.ok) throw new Error('API_CLIENT_CREATE_FAILED');
      return (await response.json()) as {
        client: { clientId: string };
        secret: string;
      };
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'api-clients'] });
      setCredentials({ clientId: result.client.clientId, secret: result.secret });
    },
    onError: () => toast.error(t('admin.apiClientsCreateError')),
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/v1/admin/api-clients/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('API_CLIENT_REVOKE_FAILED');
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'api-clients'] });
      toast.success(t('admin.apiClientsRevoked'));
      setRevokeTarget(null);
    },
    onError: () => toast.error(t('admin.apiClientsRevokeError')),
  });

  const closeDialog = () => {
    setDialogOpen(false);
    setName('');
    setOwnerId('');
    setScopes([]);
    setCredentials(null);
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle>{t('admin.apiClientsTitle')}</CardTitle>
              <CardDescription>{t('admin.apiClientsDescription')}</CardDescription>
            </div>
            <Button size="sm" className="gap-1" onClick={() => setDialogOpen(true)}>
              <Plus className="size-4" />
              {t('admin.apiClientsNew')}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {clientsQuery.isPending ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('common.loading')}</p>
          ) : clients.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t('admin.apiClientsEmpty')}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('admin.apiClientsOwner')}</TableHead>
                  <TableHead>{t('admin.apiClientsName')}</TableHead>
                  <TableHead>Client ID</TableHead>
                  <TableHead>{t('admin.apiClientsScopes')}</TableHead>
                  <TableHead>{t('admin.status')}</TableHead>
                  <TableHead>{t('admin.apiClientsLastUsed')}</TableHead>
                  <TableHead className="text-right">{t('admin.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {clients.map((client) => (
                  <TableRow key={client.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <Avatar className="size-9">
                          <AvatarImage
                            src={client.owner?.avatar ?? undefined}
                            alt={client.owner?.name ?? ''}
                          />
                          <AvatarFallback>
                            {(client.owner?.name ?? '?').slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="font-medium">{client.owner?.name ?? '—'}</div>
                          <div className="text-xs text-muted-foreground">
                            {client.owner?.email ?? client.id}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{client.name}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {client.clientId}
                      <CopyButton value={client.clientId} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {SCOPES.every((scope) => client.scopes.includes(scope)) ? (
                          <Badge key="all-scopes" variant="secondary" className="text-xs">
                            {t('admin.apiScope.all')}
                          </Badge>
                        ) : (
                          client.scopes.map((scope) => (
                            <Badge key={scope} variant="secondary" className="text-xs">
                              {t(`admin.apiScope.${scope.replace(':', '.')}` as never)}
                            </Badge>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          client.active
                            ? 'gap-1.5 border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'gap-1.5 border-destructive/30 bg-destructive/10 text-destructive'
                        }
                      >
                        {client.active ? (
                          <CircleCheck className="size-3.5" />
                        ) : (
                          <CircleX className="size-3.5" />
                        )}
                        {client.active
                          ? t('admin.apiClientsActive')
                          : t('admin.apiClientsRevokedStatus')}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {client.lastUsedAt
                        ? new Date(client.lastUsedAt).toLocaleString()
                        : t('admin.apiClientsNeverUsed')}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={!client.active || revoke.isPending}
                        aria-label={t('admin.apiClientsRevoke')}
                        title={t('admin.apiClientsRevoke')}
                        onClick={() => setRevokeTarget(client)}
                      >
                        {client.active ? (
                          <Trash2 className="size-4 text-destructive" />
                        ) : (
                          <ShieldOff className="size-4" />
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open) closeDialog();
          else setDialogOpen(true);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {credentials ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <KeyRound className="size-5 text-green-500" />
                  {t('admin.apiClientsCredentialsTitle')}
                </DialogTitle>
                <DialogDescription>{t('admin.apiClientsSecretWarning')}</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>Client ID</Label>
                  <div className="mt-1 flex items-center rounded-md border bg-muted px-3 py-2 font-mono text-sm">
                    <span className="break-all">{credentials.clientId}</span>
                    <CopyButton value={credentials.clientId} />
                  </div>
                </div>
                <div>
                  <Label>Client Secret</Label>
                  <div className="mt-1 flex items-center rounded-md border border-yellow-400 bg-yellow-50 px-3 py-2 font-mono text-sm dark:bg-yellow-950">
                    <span className="break-all">{credentials.secret}</span>
                    <CopyButton value={credentials.secret} />
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={closeDialog}>{t('admin.apiClientsUnderstood')}</Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{t('admin.apiClientsNew')}</DialogTitle>
                <DialogDescription>{t('admin.apiClientsCreateDescription')}</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="api-client-owner">{t('admin.apiClientsOwner')}</Label>
                  <Select value={ownerId} onValueChange={setOwnerId}>
                    <SelectTrigger id="api-client-owner">
                      <SelectValue placeholder={t('admin.apiClientsChooseOwner')} />
                    </SelectTrigger>
                    <SelectContent>
                      {users.map((user) => (
                        <SelectItem key={user.id} value={user.id}>
                          <span className="flex items-center gap-2">
                            <Avatar className="size-6">
                              <AvatarImage src={user.avatar ?? undefined} alt={user.name} />
                              <AvatarFallback className="border border-border bg-muted text-muted-foreground">
                                {user.name.slice(0, 1).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span>
                              {user.name} — {user.email}
                            </span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="api-client-name">{t('admin.apiClientsName')}</Label>
                  <Input
                    id="api-client-name"
                    maxLength={100}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t('admin.apiClientsScopes')}</Label>
                  <div className="space-y-2 rounded-md border p-3">
                    <div className="flex items-center gap-2 border-b pb-2">
                      <Checkbox
                        id="scope-all"
                        checked={scopes.length === SCOPES.length}
                        onCheckedChange={(checked) => setScopes(checked ? [...SCOPES] : [])}
                      />
                      <label htmlFor="scope-all" className="cursor-pointer text-sm font-medium">
                        {t('admin.apiScope.all')}
                      </label>
                    </div>
                    {SCOPES.map((scope) => (
                      <div key={scope} className="flex items-center gap-2">
                        <Checkbox
                          id={`scope-${scope}`}
                          checked={scopes.includes(scope)}
                          onCheckedChange={(checked) =>
                            setScopes((current) =>
                              checked
                                ? [...current, scope]
                                : current.filter((value) => value !== scope),
                            )
                          }
                        />
                        <label htmlFor={`scope-${scope}`} className="cursor-pointer text-sm">
                          {t(`admin.apiScope.${scope.replace(':', '.')}` as never)}
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={closeDialog}>
                  {t('admin.cancel')}
                </Button>
                <Button
                  disabled={create.isPending || !ownerId || !name.trim() || scopes.length === 0}
                  onClick={() => create.mutate()}
                >
                  {create.isPending ? t('common.loading') : t('admin.apiClientsCreate')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmActionDialog
        open={revokeTarget !== null}
        title={t('admin.apiClientsRevoke')}
        description={t('admin.apiClientsRevokeConfirm')}
        cancelLabel={t('admin.cancel')}
        confirmLabel={t('admin.apiClientsRevoke')}
        busy={revoke.isPending}
        onOpenChange={(open) => {
          if (!open && !revoke.isPending) setRevokeTarget(null);
        }}
        onConfirm={() => {
          if (revokeTarget) revoke.mutate(revokeTarget.id);
        }}
      />
    </>
  );
}
