import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { mergeDepartmentOptions } from '../lib/academicCatalog.ts';
import type { AuthUser, TeacherRecord } from '../types.ts';
import { ConfirmModal } from './ConfirmModal.tsx';

interface TeachersViewProps {
  user: AuthUser;
  triggerCreate?: number;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface TeacherForm {
  teacher_code: string;
  full_name: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  specialization: string;
}

const EMPTY_TEACHER: TeacherForm = {
  teacher_code: '',
  full_name: '',
  email: '',
  phone: '',
  department: 'Computer Science & Engineering (CSE)',
  designation: 'Assistant Professor',
  specialization: '',
};

export function TeachersView({ user, triggerCreate, onNotify }: TeachersViewProps) {
  const isAdmin = user.role === 'admin';
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TeacherRecord | null>(null);
  const [form, setForm] = useState<TeacherForm>(EMPTY_TEACHER);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<TeacherRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchTeachers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (deptFilter !== 'all') params.set('department', deptFilter);
      const res = await apiFetch<{ teachers: TeacherRecord[]; departments: string[] }>(
        `/api/teachers?${params.toString()}`
      );
      setTeachers(res.teachers);
      setDepartments(res.departments);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load faculty.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, deptFilter, onNotify]);

  useEffect(() => {
    fetchTeachers();
  }, [fetchTeachers]);

  useEffect(() => {
    if (triggerCreate && triggerCreate > 0 && isAdmin) {
      openCreate();
    }
  }, [triggerCreate, isAdmin]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_TEACHER);
    setModalOpen(true);
  }

  function openEdit(t: TeacherRecord) {
    setEditing(t);
    setForm({
      teacher_code: t.teacher_code,
      full_name: t.full_name,
      email: t.email,
      phone: t.phone,
      department: t.department,
      designation: t.designation,
      specialization: t.specialization,
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/teachers/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        onNotify(`Updated faculty record for ${form.full_name}.`, 'success');
      } else {
        await apiFetch('/api/teachers', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        onNotify(`Added faculty member ${form.full_name}.`, 'success');
      }
      setModalOpen(false);
      fetchTeachers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save faculty.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/teachers/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify(`Removed faculty member ${deleteTarget.full_name}.`, 'success');
      setDeleteTarget(null);
      fetchTeachers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete faculty.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Faculty Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {teachers.length} faculty {teachers.length === 1 ? 'member' : 'members'} across academic departments
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Faculty
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, faculty code, email, or specialization..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="all">All Departments</option>
          {mergeDepartmentOptions(departments).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Name &amp; Email</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Designation &amp; Focus</th>
                <th className="px-5 py-3 text-right">Subjects</th>
                {isAdmin && <th className="px-5 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={isAdmin ? 6 : 5} className="px-5 py-3.5">
                      <div className="h-5 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : teachers.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    No faculty records found.
                  </td>
                </tr>
              ) : (
                teachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                      {t.teacher_code}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {t.full_name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t.email} · <span className="font-mono">{t.phone}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-800 dark:text-slate-200">
                      {t.department}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="text-slate-800 dark:text-slate-200">{t.designation}</div>
                      {t.specialization && (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {t.specialization}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {t.assigned_subjects_count ?? 0}
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(t)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            aria-label={`Edit ${t.full_name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(t)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            aria-label={`Delete ${t.full_name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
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
                {editing ? 'Update Faculty Member' : 'Add Faculty Member'}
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Faculty Code
                  </label>
                  <input
                    type="text"
                    required
                    value={form.teacher_code}
                    onChange={(e) => setForm({ ...form, teacher_code: e.target.value })}
                    placeholder="FAC-105"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Department / Branch
                  </label>
                  <select
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {mergeDepartmentOptions([form.department, ...departments]).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Designation
                  </label>
                  <input
                    type="text"
                    required
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Specialization
                </label>
                <input
                  type="text"
                  value={form.specialization}
                  onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                  placeholder="e.g., Distributed Systems & Cloud"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] disabled:opacity-50 dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Faculty'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Faculty Member"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.full_name} (${deleteTarget.teacher_code})? Subjects assigned to them will remain unassigned.`
            : ''
        }
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
