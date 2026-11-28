'use client';

import { AdminDataView } from '@/components/common/AdminDataView';
import { authSettingsApi } from '@/data/api';
import { adminApi } from '@/lib/api-client';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StatusBadge,
} from '@allgo/ui';
import { MoreVerticalIcon, UserAccountIcon, ViewIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

const USER_CREATE_ROLE_ITEMS = {
  CUSTOMER: 'Customer',
  MERCHANT: 'Merchant',
  DELIVERY_PARTNER: 'Delivery Partner',
  CITY_OPS: 'City Operations',
  ADMIN: 'System Administrator',
};

const USER_ROLE_ITEMS = {
  ALL: 'All Roles',
  CUSTOMER: 'Customer',
  MERCHANT: 'Merchant',
  DELIVERY_PARTNER: 'Delivery Partner',
  ADMIN: 'System Administrator',
  CITY_OPS: 'City Operations Dispatcher',
};

const USER_STATUS_ITEMS = {
  ALL: 'All Statuses',
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  BLOCKED: 'Blocked',
  PENDING_VERIFICATION: 'Pending Verification',
};

export default function UsersDirectoryPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [phoneSearch, setPhoneSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Create User Dialog
  const [showCreate, setShowCreate] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [createEmail, setCreateEmail] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createName, setCreateName] = useState('');
  const [createRole, setCreateRole] = useState('CUSTOMER');
  const [creating, setCreating] = useState(false);

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await adminApi.getUsers(selectedRole || undefined, selectedStatus || undefined);
      setUsers((data as any).users || (Array.isArray(data) ? data : []));
    } catch (err: any) {
      setError(err?.message || 'Failed to load user directory');
    } finally {
      setLoading(false);
    }
  }, [selectedRole, selectedStatus]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const columns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'fullName',
        header: 'User / Phone',
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div>
              <div className="font-semibold text-foreground">{u.fullName || 'Registered User'}</div>
              <div className="text-xs text-muted-foreground">{u.phone || u.email || u.id}</div>
            </div>
          );
        },
      },
      {
        accessorKey: 'roles',
        header: 'Assigned Roles',
        cell: ({ row }) => (
          <div className="flex gap-1 flex-wrap">
            {(row.original.roles || []).map((r: string) => (
              <Badge key={r} variant="secondary" className="text-xs">
                {r}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'createdAt',
        header: 'Registered Date',
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs">
            {row.original.createdAt ? new Date(row.original.createdAt).toLocaleDateString() : '—'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setSelectedUser(u)}
              >
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
                <span>View</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                  <HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} className="size-4" />
                  <span className="sr-only">User actions</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setSelectedUser(u)}>
                    <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-4" />
                    Quick View
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem render={<Link href={`/admin/users/${u.id}`} />}>
                    <HugeiconsIcon icon={UserAccountIcon} strokeWidth={2} className="size-4" />
                    View Profile &amp; RBAC
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [],
  );

  return (
    <AdminDataView
      title="User Identity & Access Management"
      subtitle="Search cross-platform identities, review assigned RBAC roles, audit phone verification, and suspend malicious users."
      onRefresh={fetchUsers}
      refreshLabel="Refresh Directory"
      headerActions={
        <Button variant="outline" size="sm" onClick={() => setShowCreate(true)}>
          Create User
        </Button>
      }
      data={users}
      columns={columns}
      loading={loading}
      error={error}
      emptyMessage="No users found matching current filters."
      itemLabel="users"
      searchPlaceholder="Search by phone number, email, or name..."
      searchValue={phoneSearch}
      onSearchChange={setPhoneSearch}
      searchPredicate={(u, q) =>
        (u.phone || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.fullName || '').toLowerCase().includes(q)
      }
      filters={[
        {
          key: 'role',
          value: selectedRole || 'ALL',
          items: USER_ROLE_ITEMS,
          onChange: (val) => setSelectedRole(val === 'ALL' ? '' : val),
          placeholder: 'All Roles',
          widthClassName: 'w-full sm:w-[190px]',
        },
        {
          key: 'status',
          value: selectedStatus || 'ALL',
          items: USER_STATUS_ITEMS,
          onChange: (val) => setSelectedStatus(val === 'ALL' ? '' : val),
          placeholder: 'All Statuses',
          widthClassName: 'w-full sm:w-[190px]',
        },
      ]}
    >
      <Sheet open={Boolean(selectedUser)} onOpenChange={(open) => !open && setSelectedUser(null)}>
        <SheetContent side="right" className="sm:max-w-lg overflow-y-auto">
          {selectedUser && (
            <>
              <SheetHeader>
                <SheetTitle>{selectedUser.fullName || 'Registered User'}</SheetTitle>
                <SheetDescription>
                  User ID: <span className="font-mono">{selectedUser.id}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-5 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Account Status</span>
                  <StatusBadge status={selectedUser.status} />
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Phone Number</div>
                    <div className="font-medium mt-0.5">{selectedUser.phone || '—'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Email Address</div>
                    <div className="font-medium mt-0.5 truncate">{selectedUser.email || '—'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Registered Date</div>
                    <div className="font-medium mt-0.5">
                      {selectedUser.createdAt
                        ? new Date(selectedUser.createdAt).toLocaleString()
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Phone Verified</div>
                    <div className="font-medium mt-0.5">
                      {selectedUser.phoneVerified ? 'Yes' : 'No'}
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-xs text-muted-foreground">Assigned RBAC Roles</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(selectedUser.roles || []).map((r: string) => (
                      <Badge key={r} variant="secondary">
                        {r}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
              <SheetFooter className="border-t border-border mt-6 pt-4">
                <Button
                  nativeButton={false}
                  render={<Link href={`/admin/users/${selectedUser.id}`} />}
                >
                  Open Full Profile &amp; RBAC
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create / Invite User</DialogTitle>
            <DialogDescription>
              Create a user with phone, email, optional password, and initial RBAC role.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCreating(true);
              setError(null);
              try {
                await authSettingsApi.createUser({
                  email: createEmail.trim() || undefined,
                  phone: createPhone.trim() || undefined,
                  password: createPassword || undefined,
                  fullName: createName.trim() || undefined,
                  role: createRole,
                });
                setShowCreate(false);
                setCreateEmail('');
                setCreatePhone('');
                setCreatePassword('');
                setCreateName('');
                await fetchUsers();
              } catch (err: any) {
                setError(err.message || 'Failed to create user');
              } finally {
                setCreating(false);
              }
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label>Full Name</Label>
              <Input
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                placeholder="Jane Doe"
              />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input
                type="email"
                value={createEmail}
                onChange={(e) => setCreateEmail(e.target.value)}
                placeholder="user@allgo.in"
              />
            </div>
            <div className="space-y-1">
              <Label>Phone (E.164)</Label>
              <Input value={createPhone} onChange={(e) => setCreatePhone(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Password (optional)</Label>
              <Input
                type="password"
                value={createPassword}
                onChange={(e) => setCreatePassword(e.target.value)}
                placeholder="Min 8 characters"
              />
            </div>
            <div className="space-y-1">
              <Label>Initial Role</Label>
              <Select
                value={createRole}
                items={USER_CREATE_ROLE_ITEMS}
                onValueChange={(v) => v && setCreateRole(v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CUSTOMER">Customer</SelectItem>
                  <SelectItem value="MERCHANT">Merchant</SelectItem>
                  <SelectItem value="DELIVERY_PARTNER">Delivery Partner</SelectItem>
                  <SelectItem value="CITY_OPS">City Operations</SelectItem>
                  <SelectItem value="ADMIN">System Administrator</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? 'Creating...' : 'Create User'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AdminDataView>
  );
}
