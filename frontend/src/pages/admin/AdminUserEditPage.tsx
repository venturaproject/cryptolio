import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ChevronsUpDown,
  ChevronLeft,
  Clock3,
  History,
  KeyRound,
  Loader2,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/context';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTableFrame } from '@/components/data-table/data-table-frame';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
type UserAuditRecord = {
  id: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  details: Record<string, unknown>;
  previousHash: string | null;
  eventHash: string;
  createdAt: string;
};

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
  const [activeTab, setActiveTab] = useState('account');
  const [auditQuery, setAuditQuery] = useState('');
  const [auditSorting, setAuditSorting] = useState<SortingState>([]);
  const [auditResult, setAuditResult] = useState<{
    userId: string;
    status: 'idle' | 'loading' | 'loaded' | 'error';
    events: UserAuditRecord[];
  }>({ userId: user.id, status: 'idle', events: [] });

  useEffect(() => {
    if (activeTab !== 'audit') return;
    if (
      auditResult.userId === user.id &&
      auditResult.status !== 'idle' &&
      auditResult.status !== 'loading'
    ) {
      return;
    }
    const controller = new AbortController();
    void fetch(`/api/v1/admin/user-audit/${user.id}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('USER_AUDIT_UNAVAILABLE');
        const events = (await response.json()) as UserAuditRecord[];
        setAuditResult({ userId: user.id, status: 'loaded', events });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setAuditResult({ userId: user.id, status: 'error', events: [] });
      });
    return () => controller.abort();
  }, [activeTab, auditResult, user.id]);
  const auditLoading =
    auditResult.userId !== user.id ||
    auditResult.status === 'idle' ||
    auditResult.status === 'loading';
  const auditError = auditResult.userId === user.id && auditResult.status === 'error';
  const audit = useMemo(
    () => (auditResult.userId === user.id ? auditResult.events : []),
    [auditResult, user.id],
  );
  const auditActionLabel = useCallback(
    (action: string) => {
      const knownActions = [
        'auth.login.succeeded',
        'operation.created',
        'operation.updated',
        'operation.deleted',
        'operation.imported',
        'user.created',
        'user.updated',
        'user.deleted',
      ];
      return knownActions.includes(action) ? t(`admin.auditAction.${action}` as never) : action;
    },
    [t],
  );

  const auditSummary = useCallback(
    (details: Record<string, unknown>) => {
      const pieces = ['symbol', 'type', 'date']
        .map((key) => details[key])
        .filter((value): value is string => typeof value === 'string' && value.length > 0);
      const fields = details.fields;
      if (Array.isArray(fields) && fields.every((field) => typeof field === 'string')) {
        pieces.push(`${t('admin.auditChangedFields')}: ${fields.join(', ')}`);
      }
      return pieces.join(' · ');
    },
    [t],
  );
  const filteredAudit = useMemo(() => {
    const query = auditQuery.trim().toLocaleLowerCase();
    if (!query) return audit;
    return audit.filter((event) =>
      [
        event.action,
        event.resourceType,
        event.resourceId ?? '',
        auditSummary(event.details),
        new Date(event.createdAt).toLocaleString(language === 'es' ? 'es-ES' : 'en-US'),
      ]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query),
    );
  }, [audit, auditQuery, auditSummary, language]);

  const auditColumns = useMemo<ColumnDef<UserAuditRecord>[]>(
    () => [
      {
        id: 'createdAt',
        accessorFn: (event) => new Date(event.createdAt).getTime(),
        header: ({ column }) => (
          <button
            type="button"
            className="-ml-3 inline-flex h-8 cursor-pointer items-center gap-2 rounded-md px-3 text-xs font-medium hover:bg-accent"
            onClick={column.getToggleSortingHandler()}
          >
            {t('admin.auditTime')}
            <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        ),
        cell: ({ row }) => (
          <time
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground"
            dateTime={row.original.createdAt}
          >
            <Clock3 className="size-3.5 shrink-0" />
            {new Date(row.original.createdAt).toLocaleString(
              language === 'es' ? 'es-ES' : 'en-US',
              { dateStyle: 'medium', timeStyle: 'short' },
            )}
          </time>
        ),
      },
      {
        id: 'action',
        accessorFn: (event) => auditActionLabel(event.action),
        header: ({ column }) => (
          <button
            type="button"
            className="-ml-3 inline-flex h-8 cursor-pointer items-center gap-2 rounded-md px-3 text-xs font-medium hover:bg-accent"
            onClick={column.getToggleSortingHandler()}
          >
            {t('admin.auditAction')}
            <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        ),
        cell: ({ row }) => (
          <span className="font-medium">{auditActionLabel(row.original.action)}</span>
        ),
      },
      {
        id: 'resource',
        accessorFn: (event) => `${event.resourceType} ${event.resourceId ?? ''}`,
        header: ({ column }) => (
          <button
            type="button"
            className="-ml-3 inline-flex h-8 cursor-pointer items-center gap-2 rounded-md px-3 text-xs font-medium hover:bg-accent"
            onClick={column.getToggleSortingHandler()}
          >
            {t('admin.auditResource')}
            <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        ),
        cell: ({ row }) => (
          <div className="min-w-36">
            <span className="block text-xs">{row.original.resourceType}</span>
            {row.original.resourceId && (
              <code className="mt-1 block max-w-48 truncate text-[10px] text-muted-foreground">
                {row.original.resourceId}
              </code>
            )}
          </div>
        ),
      },
      {
        id: 'details',
        accessorFn: (event) => auditSummary(event.details),
        header: ({ column }) => (
          <button
            type="button"
            className="-ml-3 inline-flex h-8 cursor-pointer items-center gap-2 rounded-md px-3 text-xs font-medium hover:bg-accent"
            onClick={column.getToggleSortingHandler()}
          >
            {t('admin.auditDetails')}
            <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        ),
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {auditSummary(row.original.details) || '—'}
          </span>
        ),
      },
      {
        id: 'hash',
        accessorKey: 'eventHash',
        enableSorting: false,
        header: t('admin.auditHash'),
        cell: ({ row }) => (
          <details>
            <summary className="cursor-pointer font-mono text-xs text-muted-foreground">
              {row.original.eventHash.slice(0, 12)}…
            </summary>
            <code className="mt-1 block max-w-64 break-all rounded bg-muted p-2 text-[10px]">
              {row.original.eventHash}
            </code>
            {row.original.previousHash && (
              <code className="mt-1 block max-w-64 break-all text-[10px] text-muted-foreground">
                {t('admin.auditPreviousHash')}: {row.original.previousHash}
              </code>
            )}
          </details>
        ),
      },
    ],
    [auditActionLabel, auditSummary, language, t],
  );
  const auditTable = useReactTable({
    data: filteredAudit,
    columns: auditColumns,
    state: { sorting: auditSorting },
    onSortingChange: setAuditSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  });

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
        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            setActiveTab(value);
            if (value === 'audit' && auditResult.status !== 'loaded')
              setAuditResult({ userId: user.id, status: 'loading', events: [] });
          }}
          className="space-y-4"
        >
          <TabsList className="w-full justify-start">
            <TabsTrigger value="account">
              <UserRound className="mr-2 size-4" />
              {t('admin.userDetails')}
            </TabsTrigger>
            <TabsTrigger value="audit">
              <History className="mr-2 size-4" />
              {t('admin.userAuditTitle')}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="account">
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
          </TabsContent>
          <TabsContent value="audit">
            <DataTableFrame
              table={auditTable}
              title={
                <span className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-muted-foreground" />
                  {t('admin.userAuditTitle')}
                </span>
              }
              description={t('admin.userAuditDescription')}
              showPagination={!auditLoading && !auditError}
              toolbar={
                !auditLoading &&
                !auditError && (
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                    <label className="flex h-9 min-w-0 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-muted-foreground sm:w-72">
                      <Search className="size-4 shrink-0" />
                      <input
                        className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                        value={auditQuery}
                        onChange={(event) => {
                          setAuditQuery(event.target.value);
                          auditTable.setPageIndex(0);
                        }}
                        placeholder={t('admin.search')}
                        aria-label={t('admin.search')}
                      />
                    </label>
                  </div>
                )
              }
            >
              {auditLoading ? (
                <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  {t('admin.userAuditLoading')}
                </div>
              ) : auditError ? (
                <div className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <p role="alert" className="text-sm text-destructive">
                    {t('admin.userAuditError')}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setAuditResult({ userId: user.id, status: 'loading', events: [] })
                    }
                  >
                    {t('admin.userAuditRetry')}
                  </Button>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <Table className="min-w-[850px] text-left text-xs">
                      <TableHeader>
                        {auditTable.getHeaderGroups().map((headerGroup) => (
                          <TableRow key={headerGroup.id}>
                            {headerGroup.headers.map((header) => (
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
                        {auditTable.getRowModel().rows.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={auditColumns.length}
                              className="h-24 px-4 text-center text-muted-foreground"
                            >
                              {audit.length === 0
                                ? t('admin.userAuditEmpty')
                                : t('admin.noAuditSearchResults')}
                            </TableCell>
                          </TableRow>
                        ) : (
                          auditTable.getRowModel().rows.map((row) => (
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
          </TabsContent>
        </Tabs>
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
