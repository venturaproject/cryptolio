import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronsUpDown,
  CircleCheck,
  CircleX,
  Copy,
  KeyRound,
  Plus,
  Search,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type HeaderContext,
  type SortingState,
} from '@tanstack/react-table';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTableFrame } from '@/components/data-table/data-table-frame';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ConfirmActionDialog } from '@/components/ui/confirm-action-dialog';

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
const EMPTY_CLIENTS: ApiClient[] = [];

function sortableHeader(label: string) {
  return ({ column }: HeaderContext<ApiClient, unknown>) => (
    <button
      type="button"
      className="-ml-3 inline-flex h-8 cursor-pointer items-center gap-2 rounded-md px-3 text-xs font-medium hover:bg-accent"
      onClick={column.getToggleSortingHandler()}
    >
      {label}
      <ChevronsUpDown className="size-3.5 text-muted-foreground" />
    </button>
  );
}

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
  const [query, setQuery] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);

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
  const clients = clientsQuery.data ?? EMPTY_CLIENTS;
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

  const filteredClients = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    if (!search) return clients;
    return clients.filter((client) =>
      [
        client.owner?.name ?? '',
        client.owner?.email ?? '',
        client.name,
        client.clientId,
        client.scopes
          .map((scope) => t(`admin.apiScope.${scope.replace(':', '.')}` as never))
          .join(' '),
        client.active ? t('admin.apiClientsActive') : t('admin.apiClientsRevokedStatus'),
        client.lastUsedAt
          ? new Date(client.lastUsedAt).toLocaleString()
          : t('admin.apiClientsNeverUsed'),
      ]
        .join(' ')
        .toLocaleLowerCase()
        .includes(search),
    );
  }, [clients, query, t]);

  const columns = useMemo<ColumnDef<ApiClient>[]>(
    () => [
      {
        id: 'owner',
        accessorFn: (client) => `${client.owner?.name ?? ''} ${client.owner?.email ?? ''}`,
        header: sortableHeader(t('admin.apiClientsOwner')),
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <Avatar className="size-9">
              <AvatarImage
                src={row.original.owner?.avatar ?? undefined}
                alt={row.original.owner?.name ?? ''}
              />
              <AvatarFallback>
                {(row.original.owner?.name ?? '?').slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="font-medium">{row.original.owner?.name ?? '—'}</div>
              <div className="text-xs text-muted-foreground">
                {row.original.owner?.email ?? row.original.id}
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'name',
        accessorKey: 'name',
        header: sortableHeader(t('admin.apiClientsName')),
      },
      {
        id: 'clientId',
        accessorKey: 'clientId',
        header: sortableHeader('Client ID'),
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.clientId}
            <CopyButton value={row.original.clientId} />
          </span>
        ),
      },
      {
        id: 'scopes',
        accessorFn: (client) => client.scopes.join(' '),
        header: sortableHeader(t('admin.apiClientsScopes')),
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {SCOPES.every((scope) => row.original.scopes.includes(scope)) ? (
              <Badge variant="secondary" className="text-xs">
                {t('admin.apiScope.all')}
              </Badge>
            ) : (
              row.original.scopes.map((scope) => (
                <Badge key={scope} variant="secondary" className="text-xs">
                  {t(`admin.apiScope.${scope.replace(':', '.')}` as never)}
                </Badge>
              ))
            )}
          </div>
        ),
      },
      {
        id: 'active',
        accessorFn: (client) => client.active,
        header: sortableHeader(t('admin.status')),
        cell: ({ row }) => (
          <Badge
            variant="outline"
            className={
              row.original.active
                ? 'gap-1.5 border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'gap-1.5 border-destructive/30 bg-destructive/10 text-destructive'
            }
          >
            {row.original.active ? (
              <CircleCheck className="size-3.5" />
            ) : (
              <CircleX className="size-3.5" />
            )}
            {row.original.active ? t('admin.apiClientsActive') : t('admin.apiClientsRevokedStatus')}
          </Badge>
        ),
      },
      {
        id: 'lastUsedAt',
        accessorFn: (client) => (client.lastUsedAt ? new Date(client.lastUsedAt).getTime() : 0),
        header: sortableHeader(t('admin.apiClientsLastUsed')),
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {row.original.lastUsedAt
              ? new Date(row.original.lastUsedAt).toLocaleString()
              : t('admin.apiClientsNeverUsed')}
          </span>
        ),
      },
      {
        id: 'actions',
        enableSorting: false,
        header: t('admin.actions'),
        cell: ({ row }) => (
          <div className="text-right">
            <Button
              variant="ghost"
              size="icon"
              disabled={!row.original.active || revoke.isPending}
              aria-label={t('admin.apiClientsRevoke')}
              title={t('admin.apiClientsRevoke')}
              onClick={() => setRevokeTarget(row.original)}
            >
              {row.original.active ? (
                <Trash2 className="size-4 text-destructive" />
              ) : (
                <ShieldOff className="size-4" />
              )}
            </Button>
          </div>
        ),
      },
    ],
    [revoke.isPending, t],
  );
  const table = useReactTable({
    data: filteredClients,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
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
      <DataTableFrame
        table={table}
        title={t('admin.apiClientsTitle')}
        description={t('admin.apiClientsDescription')}
        showPagination={!clientsQuery.isPending && !clientsQuery.isError}
        toolbar={
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            <label className="flex h-9 min-w-0 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-muted-foreground sm:w-72">
              <Search className="size-4 shrink-0" />
              <input
                className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  table.setPageIndex(0);
                }}
                placeholder={t('admin.search')}
                aria-label={t('admin.search')}
              />
            </label>
            <Button size="sm" className="shrink-0 gap-1" onClick={() => setDialogOpen(true)}>
              <Plus className="size-4" />
              {t('admin.apiClientsNew')}
            </Button>
          </div>
        }
      >
        {clientsQuery.isPending ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t('common.loading')}</p>
        ) : clientsQuery.isError ? (
          <p className="py-8 text-center text-sm text-destructive" role="alert">
            {t('admin.requestError')}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table className="min-w-[850px] text-left text-xs">
                <TableHeader>
                  {table.getHeaderGroups().map((group) => (
                    <TableRow key={group.id}>
                      {group.headers.map((header) => (
                        <TableHead key={header.id} className="px-4 text-[10px]">
                          {header.isPlaceholder
                            ? null
                            : flexRender(header.column.columnDef.header, header.getContext())}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {table.getRowModel().rows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={columns.length}
                        className="h-24 px-4 text-center text-muted-foreground"
                      >
                        {clients.length === 0
                          ? t('admin.apiClientsEmpty')
                          : t('admin.apiClientsNoSearchResults')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    table.getRowModel().rows.map((row) => (
                      <TableRow key={row.id}>
                        {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id} className="px-4">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </DataTableFrame>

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
