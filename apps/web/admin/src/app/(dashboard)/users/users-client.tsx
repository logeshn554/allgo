'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Selection } from '@heroui/react';
import { Button, Chip, Form, Modal, Tabs, Tooltip } from '@heroui/react';
import {
  AdminDataTable,
  AdminIcon,
  AppAvatar,
  AppButton,
  AppInput,
  AppSelect,
  appToast,
  type AdminDataTableColumn,
} from '@org/ui-web';
import type { AdminUserRow } from '../../../lib/admin-types';
import { adminApi } from '../../../lib/auth';
import { SuspendUserModal } from './suspend-user-modal';
import { ALL_USER_ROLE_OPTIONS, UserDetailDrawer } from './user-detail-drawer';

const INVITE_ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin' },
  { value: 'operations_manager', label: 'Operations Manager' },
  { value: 'support_manager', label: 'Support Manager' },
  { value: 'finance_manager', label: 'Finance Manager' },
  { value: 'verification_manager', label: 'Verification Manager' },
  { value: 'content_moderator', label: 'Content Moderator' },
];

const FILTER_ROLE_OPTIONS = [{ value: 'all', label: 'All Roles' }, ...ALL_USER_ROLE_OPTIONS];

export function AdminUsersClient({ initialUsers }: { initialUsers: AdminUserRow[] | null }) {
  const [users, setUsers] = useState<AdminUserRow[] | null>(initialUsers);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [selectedKeys, setSelectedKeys] = useState<Selection>(new Set());

  const [detailUserId, setDetailUserId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'overview' | 'edit' | 'security' | 'audit'>(
    'overview',
  );
  const [detailOpen, setDetailOpen] = useState(false);

  const [suspendTarget, setSuspendTarget] = useState<{
    ids: string[];
    label: string;
    clearBulk?: () => void;
  } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createRole, setCreateRole] = useState('customer');
  const [submittingCreate, setSubmittingCreate] = useState(false);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState('operations_manager');
  const [submittingInvite, setSubmittingInvite] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    const data = await adminApi.get<AdminUserRow[]>('/admin/users?limit=100');
    setUsers(data);
  }, []);

  useEffect(() => {
    if (initialUsers !== null) {
      setUsers(initialUsers);
      return;
    }
    void loadUsers().catch(() => {
      setUsers([]);
    });
  }, [initialUsers, loadUsers]);

  const filteredUsers = useMemo(() => {
    if (!users) return null;
    const term = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === 'active' && u.banned) return false;
      if (statusFilter === 'suspended' && !u.banned) return false;
      const normalizedRole = u.role || 'customer';
      if (roleFilter !== 'all' && normalizedRole !== roleFilter) return false;
      if (!term) return true;
      return [u.name, u.email, u.phoneNumber || '', normalizedRole]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [users, search, statusFilter, roleFilter]);

  function openUserDrawer(id: string, tab: 'overview' | 'edit' = 'overview') {
    setDetailUserId(id);
    setDetailTab(tab);
    setDetailOpen(true);
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setSubmittingCreate(true);
    try {
      await adminApi.post('/admin/users', {
        name: createName,
        email: createEmail,
        password: createPassword,
        ...(createPhone.trim() ? { phoneNumber: createPhone.trim() } : {}),
        role: createRole,
      });
      setCreateName('');
      setCreateEmail('');
      setCreatePhone('');
      setCreatePassword('');
      setCreateOpen(false);
      appToast.success('User created', 'Account provisioned via Better Auth.');
      await loadUsers();
    } catch (err) {
      appToast.danger(
        'Create failed',
        err instanceof Error ? err.message : 'Unable to create user.',
      );
    } finally {
      setSubmittingCreate(false);
    }
  }

  async function handleInviteAdmin(e: FormEvent) {
    e.preventDefault();
    setSubmittingInvite(true);
    try {
      await adminApi.post('/admin/invitations', {
        email: inviteEmail,
        name: inviteName,
        role: inviteRole,
      });
      setInviteEmail('');
      setInviteName('');
      setInviteOpen(false);
      appToast.success('Invitation sent', 'Administrator invite token generated.');
    } catch (err) {
      appToast.danger(
        'Invite failed',
        err instanceof Error ? err.message : 'Unable to send invite.',
      );
    } finally {
      setSubmittingInvite(false);
    }
  }

  const handleReactivateUser = useCallback(
    async (userId: string) => {
      setUpdatingUserId(userId);
      try {
        await adminApi.patch(`/admin/users/${userId}/status`, { banned: false });
        appToast.success('User reactivated', 'Account status updated.');
        await loadUsers();
      } catch (err) {
        appToast.danger(
          'Update failed',
          err instanceof Error ? err.message : 'Unable to reactivate user.',
        );
      } finally {
        setUpdatingUserId(null);
      }
    },
    [loadUsers],
  );

  const handleBulkReactivate = useCallback(
    async (keys: Selection, clearSelection: () => void) => {
      if (!filteredUsers) return;
      const targetIds =
        keys === 'all' ? filteredUsers.map((u) => u.id) : Array.from(keys).map((k) => String(k));
      if (targetIds.length === 0) return;

      const results = await Promise.allSettled(
        targetIds.map((id) => adminApi.patch(`/admin/users/${id}/status`, { banned: false })),
      );
      const succeeded = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.length - succeeded;
      clearSelection();
      if (failed === 0) {
        appToast.success('Accounts reactivated', `Updated ${succeeded} user(s).`);
      } else if (succeeded > 0) {
        appToast.danger(
          'Partial update',
          `Reactivated ${succeeded} user(s), but ${failed} failed.`,
        );
      } else {
        appToast.danger('Update failed', 'Unable to reactivate the selected users.');
      }
      await loadUsers();
    },
    [filteredUsers, loadUsers],
  );

  const columns: AdminDataTableColumn<AdminUserRow>[] = useMemo(
    () => [
      {
        id: 'name',
        header: 'Member',
        allowsSorting: true,
        sortValue: (u) => u.name.toLowerCase(),
        cell: (u) => (
          <div className="flex items-center gap-2.5">
            <AppAvatar name={u.name || u.email} size="sm" className="h-8 w-8 shrink-0" />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium text-foreground">{u.name}</span>
              <span className="truncate text-xs text-muted">
                {[u.email, u.phoneNumber].filter(Boolean).join(' · ')}
              </span>
            </div>
          </div>
        ),
      },
      {
        id: 'role',
        header: 'Role',
        allowsSorting: true,
        sortValue: (u) => (u.role || 'customer').toLowerCase(),
        cell: (u) => (
          <Chip size="sm" variant="soft" color="default">
            <Chip.Label className="capitalize">
              {(u.role || 'customer').replace(/_/g, ' ')}
            </Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'verified',
        header: 'Verification',
        cell: (u) => (
          <div className="flex flex-wrap gap-1">
            <Chip size="sm" variant="soft" color={u.emailVerified ? 'success' : 'default'}>
              <Chip.Label>{u.emailVerified ? 'Email OK' : 'Email Pending'}</Chip.Label>
            </Chip>
            {u.phoneNumber ? (
              <Chip size="sm" variant="soft" color={u.phoneNumberVerified ? 'success' : 'warning'}>
                <Chip.Label>{u.phoneNumberVerified ? 'Phone OK' : 'Phone Pending'}</Chip.Label>
              </Chip>
            ) : null}
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        allowsSorting: true,
        sortValue: (u) => (u.banned ? 'suspended' : 'active'),
        cell: (u) =>
          u.banned ? (
            <Tooltip delay={200}>
              <Chip size="sm" variant="soft" color="danger">
                <Chip.Label className="inline-flex items-center gap-1">
                  Suspended
                  {u.banExpires ? <AdminIcon name="clock" className="h-3 w-3" /> : null}
                </Chip.Label>
              </Chip>
              <Tooltip.Content>
                {u.banReason || 'Suspended'}
                {u.banExpires
                  ? ` (Until ${new Date(u.banExpires).toLocaleDateString('en-IN')})`
                  : ' (Permanent)'}
              </Tooltip.Content>
            </Tooltip>
          ) : (
            <Chip size="sm" variant="soft" color="success">
              <Chip.Label>Active</Chip.Label>
            </Chip>
          ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'end',
        cell: (u) => (
          <div className="flex items-center justify-end gap-1.5">
            <Tooltip delay={250}>
              <Button
                isIconOnly
                size="sm"
                variant="outline"
                aria-label={`View details for ${u.name}`}
                onPress={() => openUserDrawer(u.id, 'overview')}
              >
                <AdminIcon name="view" />
              </Button>
              <Tooltip.Content>View Details</Tooltip.Content>
            </Tooltip>
            <Tooltip delay={250}>
              <Button
                isIconOnly
                size="sm"
                variant="outline"
                aria-label={`Edit ${u.name}`}
                onPress={() => openUserDrawer(u.id, 'edit')}
              >
                <AdminIcon name="edit" />
              </Button>
              <Tooltip.Content>Edit User</Tooltip.Content>
            </Tooltip>
            {u.banned ? (
              <Button
                size="sm"
                variant="primary"
                isDisabled={updatingUserId === u.id}
                onPress={() => void handleReactivateUser(u.id)}
              >
                <AdminIcon name="userCheck" />
                Reactivate
              </Button>
            ) : (
              <Button
                size="sm"
                variant="danger-soft"
                isDisabled={updatingUserId === u.id}
                onPress={() =>
                  setSuspendTarget({
                    ids: [u.id],
                    label: u.name,
                  })
                }
              >
                <AdminIcon name="ban" />
                Suspend
              </Button>
            )}
          </div>
        ),
      },
    ],
    [updatingUserId, handleReactivateUser],
  );

  return (
    <div className="flex flex-col gap-6">
      <AdminDataTable
        title="Accounts Directory"
        description="View full profiles, edit Better Auth users, reset passwords, and manage sessions."
        items={filteredUsers}
        getRowKey={(u) => u.id}
        columns={columns}
        selectionMode="multiple"
        selectedKeys={selectedKeys}
        onSelectionChange={setSelectedKeys}
        renderBulkActions={(keys, clearSelection) => {
          const ids =
            keys === 'all'
              ? (filteredUsers ?? []).map((u) => u.id)
              : Array.from(keys).map((k) => String(k));
          return (
            <>
              <Button
                size="sm"
                variant="primary"
                onPress={() => void handleBulkReactivate(keys, clearSelection)}
              >
                <AdminIcon name="userCheck" />
                Reactivate Selected
              </Button>
              <Button
                size="sm"
                variant="danger-soft"
                onPress={() =>
                  setSuspendTarget({
                    ids,
                    label: `${ids.length} selected user(s)`,
                    clearBulk: clearSelection,
                  })
                }
              >
                <AdminIcon name="ban" />
                Suspend Selected
              </Button>
            </>
          );
        }}
        initialSortDescriptor={{ column: 'name', direction: 'ascending' }}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name, email, phone..."
        emptyIcon="users"
        emptyTitle="No matching users"
        emptyDescription="Adjust your filters or search query to inspect other accounts."
        toolbarActions={
          <div className="flex flex-wrap items-center gap-2">
            <Modal isOpen={createOpen} onOpenChange={setCreateOpen}>
              <Button size="sm" variant="outline" onPress={() => setCreateOpen(true)}>
                <AdminIcon name="plus" />
                Create User
              </Button>
              <Modal.Backdrop>
                <Modal.Container>
                  <Modal.Dialog className="sm:max-w-md">
                    <Modal.CloseTrigger />
                    <Modal.Header>
                      <Modal.Heading>Create Better Auth User</Modal.Heading>
                    </Modal.Header>
                    <Modal.Body>
                      <Form onSubmit={handleCreateUser} className="flex flex-col gap-3">
                        <AppInput
                          name="createName"
                          label="Full Name"
                          placeholder="Full Name"
                          isRequired
                          value={createName}
                          onChange={setCreateName}
                        />
                        <AppInput
                          name="createEmail"
                          type="email"
                          label="Email"
                          placeholder="user@allgo.local"
                          isRequired
                          value={createEmail}
                          onChange={setCreateEmail}
                        />
                        <AppInput
                          name="createPhone"
                          label="Phone Number (optional)"
                          placeholder="+919876543210"
                          value={createPhone}
                          onChange={setCreatePhone}
                        />
                        <AppInput
                          name="createPassword"
                          type="password"
                          label="Password"
                          placeholder="Minimum 8 characters"
                          isRequired
                          value={createPassword}
                          onChange={setCreatePassword}
                        />
                        <AppSelect
                          label="Role"
                          value={createRole}
                          onChange={setCreateRole}
                          options={ALL_USER_ROLE_OPTIONS}
                        />
                        <div className="mt-2 flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onPress={() => setCreateOpen(false)}
                          >
                            Cancel
                          </Button>
                          <AppButton type="submit" variant="primary" isPending={submittingCreate}>
                            Create User
                          </AppButton>
                        </div>
                      </Form>
                    </Modal.Body>
                  </Modal.Dialog>
                </Modal.Container>
              </Modal.Backdrop>
            </Modal>

            <Modal isOpen={inviteOpen} onOpenChange={setInviteOpen}>
              <Button size="sm" variant="primary" onPress={() => setInviteOpen(true)}>
                <AdminIcon name="plus" />
                Invite Admin
              </Button>
              <Modal.Backdrop>
                <Modal.Container>
                  <Modal.Dialog className="sm:max-w-md">
                    <Modal.CloseTrigger />
                    <Modal.Header>
                      <Modal.Heading>Invite Platform Administrator</Modal.Heading>
                    </Modal.Header>
                    <Modal.Body>
                      <Form onSubmit={handleInviteAdmin} className="flex flex-col gap-3">
                        <AppInput
                          name="inviteEmail"
                          type="email"
                          label="Email"
                          placeholder="staff@allgo.local"
                          isRequired
                          value={inviteEmail}
                          onChange={setInviteEmail}
                        />
                        <AppInput
                          name="inviteName"
                          label="Full Name"
                          placeholder="Full Name"
                          isRequired
                          value={inviteName}
                          onChange={setInviteName}
                        />
                        <AppSelect
                          label="Platform Role"
                          value={inviteRole}
                          onChange={setInviteRole}
                          options={INVITE_ROLE_OPTIONS}
                        />
                        <div className="mt-2 flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onPress={() => setInviteOpen(false)}
                          >
                            Cancel
                          </Button>
                          <AppButton type="submit" variant="primary" isPending={submittingInvite}>
                            Send Invitation
                          </AppButton>
                        </div>
                      </Form>
                    </Modal.Body>
                  </Modal.Dialog>
                </Modal.Container>
              </Modal.Backdrop>
            </Modal>
          </div>
        }
        filterBar={
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <Tabs
              selectedKey={statusFilter}
              onSelectionChange={(key) =>
                setStatusFilter(key === 'active' || key === 'suspended' ? key : 'all')
              }
              aria-label="Filter users by account status"
            >
              <Tabs.ListContainer>
                <Tabs.List>
                  <Tabs.Tab id="all">
                    All
                    <Tabs.Indicator />
                  </Tabs.Tab>
                  <Tabs.Tab id="active">
                    Active
                    <Tabs.Indicator />
                  </Tabs.Tab>
                  <Tabs.Tab id="suspended">
                    Suspended
                    <Tabs.Indicator />
                  </Tabs.Tab>
                </Tabs.List>
              </Tabs.ListContainer>
            </Tabs>

            <div className="w-48">
              <AppSelect
                label=""
                value={roleFilter}
                onChange={setRoleFilter}
                options={FILTER_ROLE_OPTIONS}
              />
            </div>
          </div>
        }
      />

      <UserDetailDrawer
        userId={detailUserId}
        initialTab={detailTab}
        isOpen={detailOpen}
        onOpenChange={setDetailOpen}
        onUserUpdated={loadUsers}
      />

      <SuspendUserModal
        isOpen={Boolean(suspendTarget)}
        onOpenChange={(open) => {
          if (!open) setSuspendTarget(null);
        }}
        targetLabel={suspendTarget?.label || 'User'}
        onConfirm={async ({ reason, banExpiresInSeconds }) => {
          if (!suspendTarget) return;
          try {
            await Promise.all(
              suspendTarget.ids.map((id) =>
                adminApi.patch(`/admin/users/${id}/status`, {
                  banned: true,
                  reason,
                  banExpiresInSeconds,
                }),
              ),
            );
            suspendTarget.clearBulk?.();
            appToast.success(
              'Account(s) suspended',
              `Suspended ${suspendTarget.ids.length} account(s).`,
            );
            await loadUsers();
          } catch (err) {
            appToast.danger(
              'Suspend failed',
              err instanceof Error ? err.message : 'Unable to suspend user.',
            );
          }
        }}
      />
    </div>
  );
}
