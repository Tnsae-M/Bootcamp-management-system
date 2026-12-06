import React, { useEffect, useState } from 'react';
import {
  Users,
  Search,
  Shield,
  KeyRound,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { usersService } from '@/services/users.service';
import { divisionsService } from '@/services/divisions.service';
import { bootcampsService } from '@/services/bootcamps.service';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { fetchCurrentUser } from '@/features/auth/authSlice';
import {
  getAdminDivisionIds,
  filterAdminBootcamps,
  canDivisionAdminManageAssignment,
  getRequiredScopeType,
  mergePendingRoleAssignment,
} from '@/utils/scope';
import { User, Division, Bootcamp, UserRoleAssignment, ScopeType } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

const AVAILABLE_ROLES = [
  'SUPER_ADMIN',
  'DIVISION_ADMIN',
  'DIVISION_MEMBER',
  'INSTRUCTOR',
  'STUDENT',
  'GUEST',
];

export default function AdminUsers() {
  const dispatch = useAppDispatch();
  const { user: currentUser, activeRole } = useAppSelector((state) => state.auth);
  const [users, setUsers] = useState<User[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [bootcamps, setBootcamps] = useState<Bootcamp[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const isSuperAdminActive = getAdminDivisionIds(currentUser, activeRole) === null;
  const managedBootcamps = filterAdminBootcamps(bootcamps, currentUser, activeRole);
  const managedBootcampIds = new Set(managedBootcamps.map((b) => b.id));
  const assignableRoles = isSuperAdminActive ? AVAILABLE_ROLES : ['INSTRUCTOR', 'STUDENT'];

  // Scoped Roles Modal (ADR-0005 / ADR-0017)
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [roleAssignments, setRoleAssignments] = useState<UserRoleAssignment[]>([]);
  const [draftRole, setDraftRole] = useState<string>('');
  const [draftScopeId, setDraftScopeId] = useState<string>('');
  const [updatingRoles, setUpdatingRoles] = useState(false);

  // Admin Reset Password Modal
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resettingPwd, setResettingPwd] = useState(false);

  useEffect(() => {
    loadUsers();
  }, [activeRole]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const [userList, divList, bcList] = await Promise.all([
        usersService.getUsers(),
        divisionsService.getDivisions().catch(() => []),
        bootcampsService.getBootcamps().catch(() => []),
      ]);
      setUsers(userList);
      setDivisions(divList);
      setBootcamps(bcList);
    } catch {
      toast.error('Failed to load user accounts');
    } finally {
      setLoading(false);
    }
  };

  const resolveScopeLabel = (scopeType: string, scopeId?: string | null) => {
    if (scopeType === 'GLOBAL' || !scopeId) return 'Global';
    if (scopeType === 'DIVISION') {
      return divisions.find((d) => d.id === scopeId)?.name || scopeId;
    }
    if (scopeType === 'BOOTCAMP') {
      const bc = bootcamps.find((b) => b.id === scopeId);
      return bc?.title || bc?.name || scopeId;
    }
    return scopeId;
  };

  const syncDraftScopeDefault = (role: string) => {
    const reqScope = getRequiredScopeType(role);
    if (reqScope === 'DIVISION') {
      setDraftScopeId(divisions[0]?.id || '');
    } else if (reqScope === 'BOOTCAMP') {
      setDraftScopeId(managedBootcamps[0]?.id || '');
    } else {
      setDraftScopeId('');
    }
  };

  const openRolesModal = (u: User) => {
    setSelectedUser(u);
    if (u.roleAssignments && u.roleAssignments.length > 0) {
      setRoleAssignments(
        u.roleAssignments.map((a) => ({
          role: String(a.role).toUpperCase(),
          scopeType: (String(a.scopeType || 'GLOBAL').toUpperCase() as ScopeType),
          scopeId: a.scopeId || null,
        }))
      );
    } else {
      const fallbackRoles = u.roles?.map((r) => r.toUpperCase()) || ['GUEST'];
      setRoleAssignments(
        fallbackRoles.map((r) => ({
          role: r,
          scopeType: getRequiredScopeType(r),
          scopeId: null,
        }))
      );
    }
    setDraftRole('');
    setDraftScopeId('');
    setRoleModalOpen(true);
  };

  const handleAddAssignment = () => {
    if (!draftRole) {
      toast.error('Please select a role to add');
      return;
    }

    const merged = mergePendingRoleAssignment(roleAssignments, draftRole, draftScopeId);
    if (merged.error) {
      toast.error(merged.error);
      return;
    }

    if (!merged.added) {
      toast.error('This role and scope assignment is already listed');
      return;
    }

    setRoleAssignments(merged.assignments);
    setDraftRole('');
    setDraftScopeId('');
  };

  const handleRemoveAssignment = (index: number) => {
    setRoleAssignments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRolesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    const merged = mergePendingRoleAssignment(roleAssignments, draftRole, draftScopeId);
    if (merged.error) {
      toast.error(merged.error);
      return;
    }

    const nextAssignments = merged.assignments;

    if (nextAssignments.length === 0) {
      toast.error('A user must have at least one assigned role');
      return;
    }

    const invalidScoped = nextAssignments.find(
      (a) => (a.scopeType === 'DIVISION' || a.scopeType === 'BOOTCAMP') && !a.scopeId
    );
    if (invalidScoped) {
      toast.error(
        `${String(invalidScoped.role).replace(/_/g, ' ')} requires a valid ${String(invalidScoped.scopeType).toLowerCase()} target`
      );
      return;
    }

    setUpdatingRoles(true);
    try {
      const updatedUser = await usersService.updateRoles(selectedUser.id, {
        roleAssignments: nextAssignments,
      });
      if (updatedUser?.id) {
        setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
      }
      if (selectedUser.id === currentUser?.id) {
        dispatch(fetchCurrentUser());
      }
      toast.success(`Roles updated for ${selectedUser.fullName}`);
      setRoleModalOpen(false);
      await loadUsers();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update user roles');
    } finally {
      setUpdatingRoles(false);
    }
  };

  const openPwdModal = (u: User) => {
    setSelectedUser(u);
    setNewPassword('');
    setPwdModalOpen(true);
  };

  const handlePwdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || !newPassword.trim()) {
      toast.error('Password is required');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }

    setResettingPwd(true);
    try {
      await usersService.adminResetPassword(selectedUser.id, newPassword.trim());
      toast.success(`Password reset for ${selectedUser.fullName}`);
      setPwdModalOpen(false);
      setNewPassword('');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to reset password');
    } finally {
      setResettingPwd(false);
    }
  };

  const filtered = users.filter((u) => {
    const matchesSearch =
      (u.fullName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.universityId || '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesRole =
      roleFilter === 'ALL' ||
      u.roles?.some((r) => r.toUpperCase() === roleFilter);

    return matchesSearch && matchesRole;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Access & Role Governance"
      />

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center w-full sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--muted-foreground)]" />
            <Input
              placeholder="Search by name, email, or ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--foreground)]"
          >
            <option value="ALL">All Roles</option>
            {AVAILABLE_ROLES.map((r) => (
              <option key={r} value={r}>
                {r.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs text-[var(--muted-foreground)]">
          Showing {filtered.length} of {users.length} registered accounts
        </p>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-10 w-10" />}
          title="No Users Found"
          description="Zero user accounts match your filter criteria."
        />
      ) : (
        <div className="rounded-lg border border-[var(--border)] overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-[var(--muted)] border-b border-[var(--border)] text-[var(--muted-foreground)]">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">User</th>
                <th className="px-4 py-3 text-left font-semibold">Email</th>
                <th className="px-4 py-3 text-left font-semibold">University ID</th>
                <th className="px-4 py-3 text-left font-semibold">Department</th>
                <th className="px-4 py-3 text-left font-semibold">Roles</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] bg-[var(--card)]">
              {filtered.map((u, userIdx) => (
                <tr key={u.id || u._id || `user-${userIdx}`} className="hover:bg-[var(--accent)]/50 transition-colors">
                  <td className="px-4 py-3 font-semibold text-[var(--foreground)]">
                    {u.fullName || u.name || 'User'}
                  </td>
                  <td className="px-4 py-3 text-[var(--muted-foreground)]">{u.email}</td>
                  <td className="px-4 py-3 text-[var(--muted-foreground)] font-mono">
                    {u.universityId || '—'}
                  </td>
                  <td className="px-4 py-3 text-[var(--muted-foreground)]">
                    {u.department || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {u.roleAssignments && u.roleAssignments.length > 0 ? (
                        u.roleAssignments.map((a, roleIdx) => (
                          <span
                            key={`${u.id || u._id || userIdx}-${a.role}-${a.scopeType}-${a.scopeId || 'global'}-${roleIdx}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--muted)]/40 px-1.5 py-0.5 text-[10px]"
                          >
                            <StatusBadge status={a.role} className="text-[10px]" />
                            {a.scopeType !== 'GLOBAL' && (
                              <span className="text-[var(--muted-foreground)] font-medium">
                                • {resolveScopeLabel(a.scopeType, a.scopeId)}
                              </span>
                            )}
                          </span>
                        ))
                      ) : (
                        Array.from(new Set(u.roles || [])).map((r, roleIdx) => (
                          <StatusBadge
                            key={`${u.id || u._id || userIdx}-${r}-${roleIdx}`}
                            status={r}
                            className="text-[10px]"
                          />
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right space-x-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs px-2"
                      onClick={() => openRolesModal(u)}
                    >
                      <Shield className="mr-1 h-3 w-3" />
                      Roles
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs px-2 text-amber-600 dark:text-amber-400"
                      onClick={() => openPwdModal(u)}
                    >
                      <KeyRound className="mr-1 h-3 w-3" />
                      Reset Pwd
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Roles Modal */}
      <Modal
        isOpen={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title={`Assign Scoped Roles: ${selectedUser?.fullName}`}
        subtitle="Configure ADR-0005 context-scoped role assignments"
        size="md"
      >
        <form onSubmit={handleRolesSubmit} className="space-y-4">
          {/* Active Assignments */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Current Role Assignments ({roleAssignments.length}):
            </p>
            {roleAssignments.length === 0 ? (
              <p className="text-xs text-[var(--muted-foreground)] italic">
                No role assignments configured yet. Add one below.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {roleAssignments.map((assignment, idx) => (
                  <div
                    key={`${assignment.role}-${assignment.scopeType}-${assignment.scopeId || 'global'}-${idx}`}
                    className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--muted)]/30 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <StatusBadge status={assignment.role} className="text-[10px] shrink-0" />
                      <span className="text-[var(--muted-foreground)] truncate">
                        {assignment.scopeType}:{' '}
                        <strong className="text-[var(--foreground)]">
                          {resolveScopeLabel(assignment.scopeType, assignment.scopeId)}
                        </strong>
                      </span>
                    </div>
                    {canDivisionAdminManageAssignment(
                      assignment,
                      managedBootcampIds,
                      isSuperAdminActive
                    ) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0 text-red-500 hover:text-red-600"
                        onClick={() => handleRemoveAssignment(idx)}
                        aria-label="Remove role assignment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add Assignment Builder */}
          <div className="rounded-lg border border-[var(--border)] p-3 space-y-3 bg-[var(--card)]">
            <p className="text-xs font-semibold text-[var(--foreground)]">Add Scoped Role</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <FormField label="Role">
                <select
                  value={draftRole}
                  onChange={(e) => {
                    const nextRole = e.target.value;
                    setDraftRole(nextRole);
                    syncDraftScopeDefault(nextRole);
                  }}
                  className="w-full rounded-md border border-[var(--input)] bg-[var(--background)] px-2.5 py-2 text-xs text-[var(--foreground)]"
                >
                  <option value="">Select role to add...</option>
                  {assignableRoles.map((r) => (
                    <option key={r} value={r}>
                      {r.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </FormField>

              {!draftRole ? (
                <FormField label="Scope">
                  <Input value="Select a role first" disabled className="text-xs h-8" />
                </FormField>
              ) : getRequiredScopeType(draftRole) === 'DIVISION' ? (
                <FormField label="Target Division">
                  <select
                    value={draftScopeId}
                    onChange={(e) => setDraftScopeId(e.target.value)}
                    className="w-full rounded-md border border-[var(--input)] bg-[var(--background)] px-2.5 py-2 text-xs text-[var(--foreground)]"
                  >
                    <option value="">Select division...</option>
                    {divisions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : getRequiredScopeType(draftRole) === 'BOOTCAMP' ? (
                <FormField label="Target Bootcamp">
                  <select
                    value={draftScopeId}
                    onChange={(e) => setDraftScopeId(e.target.value)}
                    className="w-full rounded-md border border-[var(--input)] bg-[var(--background)] px-2.5 py-2 text-xs text-[var(--foreground)]"
                  >
                    <option value="">Select bootcamp...</option>
                    {managedBootcamps.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title || b.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : (
                <FormField label="Scope">
                  <Input value="GLOBAL (System-wide)" disabled className="text-xs h-8" />
                </FormField>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full text-xs"
              onClick={handleAddAssignment}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add Role Assignment
            </Button>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setRoleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={updatingRoles}>
              {updatingRoles ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : 'Save Roles'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        isOpen={pwdModalOpen}
        onClose={() => setPwdModalOpen(false)}
        title={`Reset Password: ${selectedUser?.fullName}`}
        subtitle="Set a new temporary or permanent password for this account"
        size="md"
      >
        <form onSubmit={handlePwdSubmit} className="space-y-4">
          <FormField label="New Password" required hint="Minimum 8 characters">
            <Input
              type="text"
              placeholder="Enter new password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={resettingPwd}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPwdModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={resettingPwd}>
              {resettingPwd ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : 'Confirm Reset'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
