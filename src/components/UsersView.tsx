import { useCallback, useEffect, useState } from 'react';
import { Database, Pencil, Plus, Trash2, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  AuthUser,
  StudentRecord,
  TeacherRecord,
  UserAccount,
  UserRole,
} from '../types.ts';
import { ConfirmModal } from './ConfirmModal.tsx';

interface UsersViewProps {
  user: AuthUser;
  triggerCreate?: number;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function UsersView({ user, triggerCreate, onNotify }: UsersViewProps) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('teacher');
  const [password, setPassword] = useState('');
  const [active, setActive] = useState(true);
  const [linkedStudentId, setLinkedStudentId] = useState('');
  const [linkedTeacherId, setLinkedTeacherId] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, sRes, tRes] = await Promise.all([
        apiFetch<{ users: UserAccount[] }>('/api/users'),
        apiFetch<{ students: StudentRecord[] }>('/api/students?limit=200'),
        apiFetch<{ teachers: TeacherRecord[] }>('/api/teachers'),
      ]);
      setUsers(uRes.users);
      setStudents(sRes.students);
      setTeachers(tRes.teachers);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load user accounts.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (triggerCreate && triggerCreate > 0) {
      openCreate();
    }
  }, [triggerCreate]);

  function openCreate() {
    setEditing(null);
    setName('');
    setEmail('');
    setRole('teacher');
    setPassword('');
    setActive(true);
    setLinkedStudentId('');
    setLinkedTeacherId('');
    setModalOpen(true);
  }

  function openEdit(u: UserAccount) {
    setEditing(u);
    setName(u.name);
    setEmail(u.email);
    setRole(u.role);
    setPassword('');
    setActive(u.active === 1);
    setLinkedStudentId(u.linked_student_id ? String(u.linked_student_id) : '');
    setLinkedTeacherId(u.linked_teacher_id ? String(u.linked_teacher_id) : '');
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name,
            active,
            password: password || undefined,
            linked_student_id:
              editing.role === 'student'
                ? linkedStudentId
                  ? Number(linkedStudentId)
                  : null
                : null,
            linked_teacher_id:
              editing.role === 'teacher'
                ? linkedTeacherId
                  ? Number(linkedTeacherId)
                  : null
                : null,
          }),
        });
        onNotify(`Updated user ${email}.`, 'success');
      } else {
        await apiFetch('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            role,
            password,
            linked_student_id:
              role === 'student' && linkedStudentId ? Number(linkedStudentId) : null,
            linked_teacher_id:
              role === 'teacher' && linkedTeacherId ? Number(linkedTeacherId) : null,
          }),
        });
        onNotify(`Created ${role} account for ${name}.`, 'success');
      }
      setModalOpen(false);
      fetchAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save user.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/users/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify(`Deleted user account ${deleteTarget.email}.`, 'success');
      setDeleteTarget(null);
      fetchAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete user.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function handleSeedSample() {
    setSeeding(true);
    try {
      const res = await apiFetch<{
        summary: {
          studentsCreated: number;
          teachersCreated: number;
          subjectsCreated: number;
        };
      }>('/api/users/seed-sample', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      onNotify(
        `Sample dataset synchronized (${res.summary.studentsCreated} new students, ${res.summary.teachersCreated} new faculty, ${res.summary.subjectsCreated} new subjects).`,
        'success'
      );
      fetchAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to seed data.', 'error');
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            User Management
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Provision administrator, faculty, and student login accounts and manage access
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedSample}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Database className="h-4 w-4" />
            {seeding ? 'Loading...' : 'Load Sample Campus Data'}
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Create User
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-5 py-3">User</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Linked Record</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5} className="px-5 py-3.5">
                      <div className="h-5 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {u.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {u.email}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 capitalize text-slate-700 dark:text-slate-300">
                      {u.role}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {u.linked_student_code || u.linked_teacher_code || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-medium">
                      <span
                        className={
                          u.active === 1
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {u.active === 1 ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          aria-label={`Edit ${u.email}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {u.id !== user.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            aria-label={`Delete ${u.email}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {editing ? 'Edit User Account' : 'Create User Account'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  disabled={Boolean(editing)}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {!editing && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="teacher">Teacher</option>
                    <option value="student">Student</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              )}

              {(editing ? editing.role === 'teacher' : role === 'teacher') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Link Faculty Record
                  </label>
                  <select
                    value={linkedTeacherId}
                    onChange={(e) => {
                      setLinkedTeacherId(e.target.value);
                      const found = teachers.find((t) => String(t.id) === e.target.value);
                      if (found && !editing) {
                        if (!name) setName(found.full_name);
                        if (!email) setEmail(found.email);
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Select faculty profile...</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.teacher_code} · {t.full_name} ({t.department})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(editing ? editing.role === 'student' : role === 'student') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Link Student Record
                  </label>
                  <select
                    value={linkedStudentId}
                    onChange={(e) => {
                      setLinkedStudentId(e.target.value);
                      const found = students.find((s) => String(s.id) === e.target.value);
                      if (found && !editing) {
                        if (!name) setName(found.full_name);
                        if (!email) setEmail(found.email);
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Select student profile...</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.student_id} · {s.full_name} ({s.department})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {editing ? 'Reset Password (leave blank to keep current)' : 'Initial Password (min 8 chars)'}
                </label>
                <input
                  type="password"
                  required={!editing}
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {editing && editing.id !== user.id && (
                <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  Account Active
                </label>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] disabled:opacity-50 dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete User Account"
        description={
          deleteTarget
            ? `Permanently delete login access for ${deleteTarget.email}?`
            : ''
        }
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
