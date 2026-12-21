import { useMemo, useState, type FormEvent } from 'react';
import {
  ChevronsUpDown,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
  X,
  UserRound,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/context';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options';
import { DataTableFrame } from '@/components/data-table/data-table-frame';
import { StatCard } from '@/components/dashboard/stat-card';
import { AdminUserEditPage } from '@/pages/admin/AdminUserEditPage';
import { AdminAccessEditPage } from '@/pages/admin/AdminAccessEditPage';
import AdminApiClientsTab from '@/pages/admin/AdminApiClientsTab';
import { ConfirmActionDialog } from '@/components/ui/confirm-action-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type Resource = 'users' | 'api-clients' | 'roles' | 'permissions';
type UserRecord = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  avatar: string | null;
  roles: string[];
  createdAt: string;
};
type PermissionRecord = { id: string; name: string; description: string };
type RoleRecord = {
  id: string;
  name: string;
  description: string;
  permissions: PermissionRecord[];
  users: UserRecord[];
};
type Row = UserRecord | RoleRecord | PermissionRecord;

const endpoints: Record<Resource, string> = {
  users: '/api/v1/admin/users',
  'api-clients': '/api/v1/admin/api-clients',
  roles: '/api/v1/admin/roles',
  permissions: '/api/v1/admin/permissions',
};

function isRole(row: Row): row is RoleRecord {
  return 'permissions' in row;
}
function isPermission(row: Row): row is PermissionRecord {
  return 'description' in row && !('permissions' in row);
}
function isUser(row: Row): row is UserRecord {
  return 'email' in row && 'roles' in row && Array.isArray(row.roles);
}

export default function AdminManagement({
  resource: initialResource = 'users',
}: {
  resource?: Resource;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [resource, setResource] = useState<Resource>(initialResource);
  const mainTab = resource === 'api-clients' ? 'api-clients' : 'users';
  const [query, setQuery] = useState('');
  const [userStatus, setUserStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = useState({});
  const [modal, setModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [accessPage, setAccessPage] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'user',
    description: '',
    permissions: [] as string[],
  });
  const titleKey = (
    resource === 'api-clients' ? 'admin.apiClientsTitle' : `admin.${resource}Title`
  ) as never;
  const descriptionKey = (
    resource === 'api-clients' ? 'admin.apiClientsDescription' : `admin.${resource}Description`
  ) as never;
  const rowsQuery = useQuery({
    queryKey: ['admin', resource],
    enabled: resource !== 'api-clients',
    queryFn: async () => {
      const response = await fetch(endpoints[resource]);
      if (!response.ok) throw new Error('ADMIN_LIST_FAILED');
      const result = (await response.json()) as Row[];
      if (resource !== 'users') return result;
      return result.map((row) => {
        if (!isUser(row) || row.avatar) return row;
        const cachedAvatar = localStorage.getItem(`crypto-avatar:${row.id}`);
        return cachedAvatar ? { ...row, avatar: cachedAvatar } : row;
      });
    },
  });
  const permissionsQuery = useQuery({
    queryKey: ['admin', 'permissions'],
    enabled: resource !== 'permissions' && resource !== 'api-clients',
    queryFn: async () => {
      const response = await fetch(endpoints.permissions);
      if (!response.ok) throw new Error('ADMIN_LIST_FAILED');
      return (await response.json()) as PermissionRecord[];
    },
  });
  const rolesQuery = useQuery({
    queryKey: ['admin', 'users', 'roles'],
    enabled: resource === 'users',
    queryFn: async () => {
      const response = await fetch(endpoints.roles);
      if (!response.ok) throw new Error('ADMIN_LIST_FAILED');
      return (await response.json()) as RoleRecord[];
    },
  });
  const rows = useMemo(() => rowsQuery.data ?? [], [rowsQuery.data]);
  const permissions = useMemo(() => permissionsQuery.data ?? [], [permissionsQuery.data]);
  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const loading = rowsQuery.isPending;
  const userRows = resource === 'users' ? rows.filter((row): row is UserRecord => isUser(row)) : [];
  const activeUsers = userRows.filter((row) => row.active).length;
  const inactiveUsers = userRows.length - activeUsers;

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        if (resource === 'api-clients') return false;
        if (
          resource === 'users' &&
          'active' in row &&
          userStatus !== 'all' &&
          row.active !== (userStatus === 'active')
        )
          return false;
        const text = isRole(row)
          ? `${row.name} ${row.description}`
          : isPermission(row)
            ? `${row.name} ${row.description}`
            : isUser(row)
              ? `${row.name} ${row.email} ${row.roles.join(' ')}`
              : '';
        return text.toLowerCase().includes(query.toLowerCase());
      }),
    [rows, query, resource, userStatus],
  );
  const columns: ColumnDef<Row>[] = (() => {
    const textColumn = (
      id: string,
      label: string,
      accessorFn: (row: Row) => string | number,
    ): ColumnDef<Row> => ({
      id,
      accessorFn,
      header: ({ column }) => (
        <button
          type="button"
          className="-ml-3 inline-flex h-8 cursor-pointer items-center gap-2 rounded-md px-3 text-xs font-medium hover:bg-accent"
          onClick={column.getToggleSortingHandler()}
        >
          {label}
          <ChevronsUpDown className="size-3.5 text-muted-foreground" />
        </button>
      ),
      cell: ({ getValue }) => String(getValue() ?? '—'),
    });
    const actionsColumn: ColumnDef<Row> = {
      id: 'actions',
      enableSorting: false,
      enableHiding: false,
      meta: { className: 'w-[88px] min-w-[88px] text-right' },
      header: t('admin.actions'),
      cell: ({ row }) => (
        <div className="flex justify-end gap-1">
          <button
            className="inline-grid size-7 place-items-center rounded hover:bg-muted"
            onClick={() => openEdit(row.original)}
            aria-label={t('admin.edit')}
            title={t('admin.edit')}
          >
            <Pencil size={15} />
          </button>
          <button
            className="inline-grid size-7 place-items-center rounded text-destructive hover:bg-destructive/10"
            onClick={() => setDeleteTarget(row.original)}
            aria-label={t('admin.delete')}
            title={t('admin.delete')}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ),
    };
    if (resource === 'users')
      return [
        {
          id: 'select',
          enableSorting: false,
          enableHiding: false,
          meta: { className: 'w-10 min-w-10' },
          header: ({ table }) => (
            <Checkbox
              checked={
                table.getIsAllPageRowsSelected() ||
                (table.getIsSomePageRowsSelected() && 'indeterminate')
              }
              onCheckedChange={(checked) => table.toggleAllPageRowsSelected(!!checked)}
              aria-label={t('table.selectAll')}
            />
          ),
          cell: ({ row }) => (
            <Checkbox
              checked={row.getIsSelected()}
              onCheckedChange={(checked) => row.toggleSelected(!!checked)}
              aria-label={t('table.selectRow')}
            />
          ),
        },
        {
          id: 'avatar',
          enableSorting: false,
          enableHiding: false,
          meta: { className: 'w-14 min-w-14' },
          header: t('admin.avatar'),
          accessorFn: (row) => (isUser(row) ? (row.avatar ?? '') : ''),
        },
        textColumn('name', t('admin.name'), (row) => row.name),
        textColumn('email', t('admin.email'), (row) => ('email' in row ? row.email : '')),
        textColumn('roles', t('admin.role'), (row) => ('roles' in row ? row.roles.join(', ') : '')),
        textColumn('active', t('admin.status'), (row) =>
          'active' in row ? (row.active ? 1 : 0) : 0,
        ),
        actionsColumn,
      ];
    if (resource === 'roles')
      return [
        textColumn('name', t('admin.role'), (row) => row.name),
        textColumn('description', t('admin.description'), (row) =>
          'description' in row ? row.description : '',
        ),
        textColumn('permissions', t('admin.assignedPermissions'), (row) =>
          isRole(row) ? row.permissions.length : 0,
        ),
        actionsColumn,
      ];
    return [
      textColumn('name', t('admin.permissionName'), (row) => row.name),
      textColumn('description', t('admin.description'), (row) =>
        'description' in row ? row.description : '',
      ),
      actionsColumn,
    ];
  })();
  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting, columnVisibility, rowSelection },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    enableRowSelection: true,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  });

  function openCreate() {
    if (resource !== 'users') {
      setEditing(null);
      setAccessPage(true);
      return;
    }
    setEditing(null);
    setForm({
      name: '',
      email: '',
      password: '',
      role: roles[0]?.name ?? 'user',
      description: '',
      permissions: [],
    });
    setError('');
    setModal(true);
  }
  function openEdit(row: Row) {
    if (resource === 'users' && 'email' in row) {
      setEditingUser(row);
      return;
    }
    if (resource !== 'users') {
      setEditing(row);
      setAccessPage(true);
      return;
    }
    setEditing(row);
    setForm({
      name: row.name,
      email: 'email' in row ? row.email : '',
      password: '',
      role: 'roles' in row ? (row.roles[0] ?? 'user') : 'user',
      description: 'description' in row ? row.description : '',
      permissions: isRole(row) ? row.permissions.map((permission) => permission.id) : [],
    });
    setError('');
    setModal(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const body =
      resource === 'users'
        ? {
            name: form.name,
            email: form.email,
            ...(form.password ? { password: form.password } : {}),
            role: form.role,
          }
        : resource === 'roles'
          ? { name: form.name, description: form.description, permissions: form.permissions }
          : { name: form.name, description: form.description };
    const url = `${endpoints[resource]}${editing ? `/${editing.id}` : ''}`;
    try {
      const response = await fetch(url, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { message?: string };
        const code = Array.isArray(payload.message) ? payload.message[0] : payload.message;
        throw new Error(
          code && code.startsWith('ADMIN_')
            ? t(`admin.error.${code.slice(6).toLowerCase()}` as never)
            : t('admin.requestError'),
        );
      }
      setModal(false);
      setNotice(
        t(
          `admin.${resource === 'users' ? (editing ? 'userUpdated' : 'userCreated') : resource === 'roles' ? (editing ? 'roleUpdated' : 'roleCreated') : editing ? 'permissionUpdated' : 'permissionCreated'}` as never,
        ),
      );
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('admin.requestError'));
    }
  }

  async function remove(row: Row) {
    setDeletePending(true);
    try {
      const response = await fetch(`${endpoints[resource]}/${row.id}`, { method: 'DELETE' });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { message?: string };
        const code = Array.isArray(payload.message) ? payload.message[0] : payload.message;
        if (code === 'ADMIN_LAST_ADMIN') throw new Error(t('admin.lastAdmin'));
        if (code === 'ADMIN_ROLE_ASSIGNED') throw new Error(t('admin.roleAssigned'));
        if (code === 'ADMIN_PERMISSION_ASSIGNED') throw new Error(t('admin.permissionAssigned'));
        if (code === 'ADMIN_ROLE_PROTECTED') throw new Error(t('admin.protectedRole'));
        throw new Error(t('admin.requestError'));
      }
      toast.success(
        t(
          `admin.${resource === 'users' ? 'userDeleted' : resource === 'roles' ? 'roleDeleted' : 'permissionDeleted'}` as never,
        ),
      );
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : t('admin.requestError'));
      setDeleteTarget(null);
    } finally {
      setDeletePending(false);
    }
  }

  if (editingUser) {
    return (
      <AdminUserEditPage
        user={editingUser}
        roles={roles}
        onCancel={() => setEditingUser(null)}
        onSaved={() => {
          setEditingUser(null);
          void queryClient.invalidateQueries({ queryKey: ['admin'] });
        }}
      />
    );
  }
  if (accessPage && resource !== 'users' && resource !== 'api-clients') {
    return (
      <AdminAccessEditPage
        resource={resource}
        record={editing as RoleRecord | PermissionRecord | null}
        permissions={permissions}
        onCancel={() => {
          setAccessPage(false);
          setEditing(null);
        }}
        onSaved={() => {
          setAccessPage(false);
          setEditing(null);
          void queryClient.invalidateQueries({ queryKey: ['admin'] });
        }}
      />
    );
  }

  if (resource === 'api-clients') {
    return (
      <section className="admin-management">
        <header className="admin-management-heading">
          <div>
            <div className="eyebrow">{t('settings.administration')}</div>
            <h1>{t('admin.usersTitle')}</h1>
            <p>{t('admin.usersDescription')}</p>
          </div>
        </header>
        <Tabs
          value={mainTab}
          onValueChange={(value) => {
            setResource(value as 'users' | 'api-clients');
            setNotice('');
            setError('');
            setQuery('');
            setSorting([]);
          }}
          className="mb-5"
        >
          <TabsList aria-label={t('settings.tabsLabel')} className="h-10 bg-transparent">
            {(['users', 'api-clients'] as const).map((tab) => (
              <TabsTrigger
                key={tab}
                value={tab}
                className="px-3 text-xs data-[state=active]:bg-muted data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                {t((tab === 'api-clients' ? 'admin.apiClientsTab' : `admin.${tab}Tab`) as never)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <AdminApiClientsTab />
      </section>
    );
  }

  return (
    <section className="admin-management">
      <header className="admin-management-heading">
        <div>
          <div className="eyebrow">{t('settings.administration')}</div>
          <h1>{t('admin.usersTitle')}</h1>
          <p>{t('admin.usersDescription')}</p>
        </div>
      </header>
      <Tabs
        value={mainTab}
        onValueChange={(value) => {
          setResource(value as 'users' | 'api-clients');
          setNotice('');
          setError('');
          setQuery('');
          setSorting([]);
        }}
        className="mb-5"
      >
        <TabsList aria-label={t('settings.tabsLabel')} className="h-10 bg-transparent">
          {(['users', 'api-clients'] as const).map((tab) => (
            <TabsTrigger
              key={tab}
              value={tab}
              className="px-3 text-xs data-[state=active]:bg-muted data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              {t((tab === 'api-clients' ? 'admin.apiClientsTab' : `admin.${tab}Tab`) as never)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="mb-4 flex flex-wrap items-center gap-2 border-t pt-3">
        <span className="mr-1 text-xs font-medium text-muted-foreground">
          {t('admin.accessControlGroup')}
        </span>
        <Button
          variant={resource === 'roles' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setResource('roles')}
        >
          {t('admin.rolesTab')}
        </Button>
        <Button
          variant={resource === 'permissions' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setResource('permissions')}
        >
          {t('admin.permissionsTab')}
        </Button>
      </div>
      {resource === 'users' && (
        <section className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title={t('admin.usersTitle')}
            value={String(userRows.length)}
            description={t('admin.usersRegistered')}
            icon={UserRound}
            tooltip={t('admin.usersRegistered')}
            sparklineColor="#6366f1"
          />
          <StatCard
            title={t('admin.active')}
            value={String(activeUsers)}
            description={t('admin.usersActiveDescription')}
            icon={UserCheck}
            tooltip={t('admin.usersActiveDescription')}
            sparklineColor="#10b981"
          />
          <StatCard
            title={t('admin.inactive')}
            value={String(inactiveUsers)}
            description={t('admin.usersInactiveDescription')}
            icon={UserX}
            tooltip={t('admin.usersInactiveDescription')}
            sparklineColor="#94a3b8"
          />
          <StatCard
            title={t('admin.rolesTitle')}
            value={String(roles.length)}
            description={t('admin.usersRolesDescription')}
            icon={Shield}
            tooltip={t('admin.usersRolesDescription')}
            sparklineColor="#f97316"
          />
        </section>
      )}
      <DataTableFrame
        table={table}
        title={t(titleKey)}
        description={t(descriptionKey)}
        toolbar={
          <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {resource === 'users' ? (
              <Tabs
                value={userStatus}
                onValueChange={(value) => {
                  setUserStatus(value as typeof userStatus);
                  table.setPageIndex(0);
                }}
                className="min-w-0"
              >
                <TabsList className="h-9 w-fit max-w-full">
                  <TabsTrigger value="all">{t('admin.allRecords')}</TabsTrigger>
                  <TabsTrigger value="active">{t('admin.active')}</TabsTrigger>
                  <TabsTrigger value="inactive">{t('admin.inactive')}</TabsTrigger>
                </TabsList>
              </Tabs>
            ) : (
              <div className="hidden md:block" />
            )}
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center md:ml-auto">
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
                />
              </label>
              <div className="flex shrink-0 items-center gap-2">
                <DataTableViewOptions
                  table={table}
                  columnLabels={{
                    avatar: t('admin.avatar'),
                    name: t('admin.name'),
                    email: t('admin.email'),
                    roles: t('admin.role'),
                    active: t('admin.status'),
                    description: t('admin.description'),
                    permissions: t('admin.assignedPermissions'),
                  }}
                />
                <Button className="shrink-0" onClick={openCreate}>
                  <Plus className="size-4" />
                  {t(`admin.add${resource[0].toUpperCase()}${resource.slice(1, -1)}` as never)}
                </Button>
              </div>
            </div>
          </div>
        }
        beforeCard={
          <>
            {notice && (
              <p className="admin-notice" role="status">
                {notice}
              </p>
            )}
            {(error || rowsQuery.isError) && (
              <p className="admin-error" role="alert">
                {error || t('admin.requestError')}
              </p>
            )}
          </>
        }
      >
        <div className="overflow-x-auto">
          <Table className="min-w-[620px] text-left text-xs">
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      colSpan={header.colSpan}
                      className={`px-4 text-[10px] ${(header.column.columnDef.meta as { className?: string } | undefined)?.className ?? ''}`}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </tr>
              ))}
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 px-4 text-center text-muted-foreground"
                  >
                    {t('common.loading')}
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 px-4 text-center text-muted-foreground"
                  >
                    {t(`admin.empty${resource[0].toUpperCase()}${resource.slice(1)}` as never)}
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id} data-state={row.getIsSelected() && 'selected'}>
                    {row.getVisibleCells().map((cell) => {
                      const original = row.original;
                      if (cell.column.id === 'select')
                        return (
                          <TableCell key={cell.id} className="w-10 min-w-10">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        );
                      if (cell.column.id === 'actions')
                        return (
                          <TableCell
                            key={cell.id}
                            className="w-[88px] min-w-[88px] px-4 text-right"
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        );
                      if (resource === 'users' && isUser(original)) {
                        if (cell.column.id === 'avatar') {
                          return (
                            <TableCell key={cell.id} className="w-14 px-3">
                              <Avatar className="size-9">
                                <AvatarImage
                                  src={original.avatar ?? undefined}
                                  alt={original.name}
                                />
                                <AvatarFallback className="border border-border bg-muted text-muted-foreground">
                                  {original.name.slice(0, 1).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                            </TableCell>
                          );
                        }
                        if (cell.column.id === 'name') {
                          return (
                            <TableCell key={cell.id} className="px-4">
                              <span className="font-medium">{original.name}</span>
                            </TableCell>
                          );
                        }
                        if (cell.column.id === 'roles')
                          return (
                            <TableCell key={cell.id} className="px-4">
                              <span className="rounded-full border px-2 py-1 text-[10px]">
                                {original.roles.join(', ')}
                              </span>
                            </TableCell>
                          );
                        if (cell.column.id === 'active')
                          return (
                            <TableCell key={cell.id} className="px-4">
                              <span
                                className={`inline-flex items-center gap-1.5 text-[10px] ${original.active ? 'text-emerald-700' : 'text-muted-foreground'}`}
                              >
                                <span
                                  className={`size-1.5 rounded-full ${original.active ? 'bg-emerald-500' : 'bg-muted-foreground'}`}
                                />
                                {original.active ? t('admin.active') : t('admin.inactive')}
                              </span>
                            </TableCell>
                          );
                      }
                      if (resource === 'roles' && isRole(original) && cell.column.id === 'name')
                        return (
                          <TableCell key={cell.id} className="px-4">
                            <span className="inline-flex items-center gap-2 font-medium">
                              <Shield size={15} />
                              {original.name}
                            </span>
                          </TableCell>
                        );
                      if (
                        resource === 'roles' &&
                        isRole(original) &&
                        cell.column.id === 'permissions'
                      )
                        return (
                          <TableCell key={cell.id} className="px-4">
                            <div className="mb-1 flex gap-1">
                              {original.permissions.slice(0, 4).map((permission) => (
                                <span
                                  key={permission.id}
                                  className="rounded-full border px-2 py-0.5 text-[9px]"
                                >
                                  {permission.name}
                                </span>
                              ))}
                              {original.permissions.length > 4 && (
                                <span className="rounded-full border px-2 py-0.5 text-[9px]">
                                  +{original.permissions.length - 4}
                                </span>
                              )}
                            </div>
                            <small className="text-muted-foreground">
                              {t('admin.permissionsCount', {
                                count: original.permissions.length,
                              })}
                            </small>
                          </TableCell>
                        );
                      if (
                        resource === 'permissions' &&
                        isPermission(original) &&
                        cell.column.id === 'name'
                      )
                        return (
                          <TableCell key={cell.id} className="px-4">
                            <code className="rounded bg-muted px-1.5 py-1 font-mono text-[10px]">
                              {original.name}
                            </code>
                          </TableCell>
                        );
                      return (
                        <TableCell key={cell.id} className="px-4">
                          {flexRender(cell.column.columnDef.cell, cell.getContext()) || '—'}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </DataTableFrame>
      {modal && (
        <div
          className="overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModal(false);
          }}
        >
          <form className="dialog admin-dialog" onSubmit={(event) => void submit(event)}>
            <button
              type="button"
              className="close"
              onClick={() => setModal(false)}
              aria-label={t('admin.cancel')}
            >
              <X size={18} />
            </button>
            <div className="eyebrow">{t('settings.administration')}</div>
            <h2>
              {t(
                editing
                  ? 'admin.edit'
                  : (`admin.add${resource[0].toUpperCase()}${resource.slice(1, -1)}` as never),
              )}
            </h2>
            <p>{t(descriptionKey)}</p>
            <div className="admin-form-fields">
              <label>
                {t('admin.name')}
                <input
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </label>
              {resource === 'users' && (
                <>
                  <label>
                    {t('admin.email')}
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(event) => setForm({ ...form, email: event.target.value })}
                    />
                  </label>
                  <label>
                    {t('admin.password')}
                    <input
                      required={!editing}
                      type="password"
                      minLength={16}
                      maxLength={72}
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(event) => setForm({ ...form, password: event.target.value })}
                    />
                    <small>{t('admin.passwordHint')}</small>
                  </label>
                  <label>
                    {t('admin.role')}
                    <Select value={form.role} onValueChange={(role) => setForm({ ...form, role })}>
                      <SelectTrigger aria-label={t('admin.role')}>
                        <SelectValue placeholder={t('admin.selectRole')} />
                      </SelectTrigger>
                      <SelectContent>
                        {roles.map((role) => (
                          <SelectItem key={role.id} value={role.name}>
                            {role.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                </>
              )}
              {resource !== 'users' && (
                <label>
                  {t('admin.description')}
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(event) => setForm({ ...form, description: event.target.value })}
                  />
                </label>
              )}
              {resource === 'roles' && (
                <fieldset>
                  <legend>{t('admin.assignedPermissions')}</legend>
                  {permissions.map((permission) => (
                    <label className="permission-check" key={permission.id}>
                      <input
                        type="checkbox"
                        checked={form.permissions.includes(permission.id)}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            permissions: event.target.checked
                              ? [...form.permissions, permission.id]
                              : form.permissions.filter((id) => id !== permission.id),
                          })
                        }
                      />
                      <span>
                        <b>{permission.name}</b>
                        <small>{permission.description}</small>
                      </span>
                    </label>
                  ))}
                  {permissions.length === 0 && <small>{t('admin.noPermissions')}</small>}
                </fieldset>
              )}
              {error && (
                <p className="admin-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            <div className="dialog-actions">
              <button type="button" className="secondary" onClick={() => setModal(false)}>
                {t('admin.cancel')}
              </button>
              <button className="primary" type="submit">
                {t('admin.save')}
              </button>
            </div>
          </form>
        </div>
      )}
      <ConfirmActionDialog
        open={deleteTarget !== null}
        title={t('admin.delete')}
        description={t('admin.confirmDelete')}
        cancelLabel={t('admin.cancel')}
        confirmLabel={t('admin.delete')}
        busy={deletePending}
        onOpenChange={(open) => {
          if (!open && !deletePending) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (deleteTarget) void remove(deleteTarget);
        }}
      />
    </section>
  );
}
