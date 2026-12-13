import { useCallback, useEffect, useState } from 'react';
import { Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  SECTION_OPTIONS,
  getSuggestedCourseForDepartment,
  mergeCourseOptions,
  mergeDepartmentOptions,
} from '../lib/academicCatalog.ts';
import type { AttendanceRecord, AuthUser, MarksRecord, StudentRecord } from '../types.ts';
import { ConfirmModal } from './ConfirmModal.tsx';

interface StudentsViewProps {
  user: AuthUser;
  triggerCreate?: number;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface StudentFormState {
  student_id: string;
  full_name: string;
  email: string;
  phone: string;
  department: string;
  course: string;
  year: string;
  section: string;
  dob: string;
}

const EMPTY_FORM: StudentFormState = {
  student_id: '',
  full_name: '',
  email: '',
  phone: '',
  department: 'Computer Science & Engineering (CSE)',
  course: 'B.E. Computer Science & Engineering',
  year: '1',
  section: 'A',
  dob: '2006-01-15',
};

export function StudentsView({ user, triggerCreate, onNotify }: StudentsViewProps) {
  const isAdmin = user.role === 'admin';
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [form, setForm] = useState<StudentFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StudentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [profileOpen, setProfileOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileData, setProfileData] = useState<{
    student: StudentRecord;
    attendanceSummary: {
      total: number;
      present: number;
      late: number;
      absent: number;
      percentage: number;
    };
    attendance: AttendanceRecord[];
    marks: MarksRecord[];
  } | null>(null);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '12',
      });
      if (search.trim()) params.set('search', search.trim());
      if (departmentFilter !== 'all') params.set('department', departmentFilter);
      if (yearFilter !== 'all') params.set('year', yearFilter);

      const res = await apiFetch<{
        students: StudentRecord[];
        total: number;
        totalPages: number;
        departments: string[];
      }>(`/api/students?${params.toString()}`);

      setStudents(res.students);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      setDepartments(res.departments);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load students.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search, departmentFilter, yearFilter, onNotify]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  useEffect(() => {
    if (triggerCreate && triggerCreate > 0 && isAdmin) {
      openCreateModal();
    }
  }, [triggerCreate, isAdmin]);

  function openCreateModal() {
    setEditingStudent(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEditModal(student: StudentRecord) {
    setEditingStudent(student);
    setForm({
      student_id: student.student_id,
      full_name: student.full_name,
      email: student.email,
      phone: student.phone,
      department: student.department,
      course: student.course,
      year: String(student.year),
      section: student.section,
      dob: student.dob,
    });
    setModalOpen(true);
  }

  async function handleSaveStudent(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        year: Number(form.year),
      };
      if (editingStudent) {
        await apiFetch(`/api/students/${editingStudent.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify(`Updated student record for ${form.full_name}.`, 'success');
      } else {
        await apiFetch('/api/students', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify(`Enrolled student ${form.full_name}.`, 'success');
      }
      setModalOpen(false);
      fetchStudents();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save student.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteStudent() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/students/${deleteTarget.id}`, { method: 'DELETE' });
      onNotify(`Removed ${deleteTarget.full_name} from directory.`, 'success');
      setDeleteTarget(null);
      fetchStudents();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete student.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function openStudentProfile(studentId: number) {
    setProfileOpen(true);
    setProfileLoading(true);
    try {
      const res = await apiFetch<{
        student: StudentRecord;
        attendanceSummary: {
          total: number;
          present: number;
          late: number;
          absent: number;
          percentage: number;
        };
        attendance: AttendanceRecord[];
        marks: MarksRecord[];
      }>(`/api/students/${studentId}`);
      setProfileData(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load student profile.', 'error');
      setProfileOpen(false);
    } finally {
      setProfileLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Student Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {total} enrolled {total === 1 ? 'student' : 'students'} matching active filters
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 transition-colors hover:bg-[#EED38B] dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Student
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by name, student ID, email, or course..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <select
          value={departmentFilter}
          onChange={(e) => {
            setPage(1);
            setDepartmentFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="all">All Departments</option>
          {mergeDepartmentOptions(departments).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select
          value={yearFilter}
          onChange={(e) => {
            setPage(1);
            setYearFilter(e.target.value);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="all">All Years</option>
          <option value="1">Year 1</option>
          <option value="2">Year 2</option>
          <option value="3">Year 3</option>
          <option value="4">Year 4</option>
        </select>
      </div>

      {/* Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-5 py-3">Student ID</th>
                <th className="px-5 py-3">Name &amp; Email</th>
                <th className="px-5 py-3">Department &amp; Course</th>
                <th className="px-5 py-3">Cohort</th>
                <th className="px-5 py-3 text-right">Attendance</th>
                <th className="px-5 py-3 text-right">Avg. Marks</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-5 py-3.5">
                      <div className="h-5 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      No students match the current filters.
                    </p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="mt-3 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        Add First Student
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                students.map((s) => {
                  const attTotal = s.attendance_total ?? 0;
                  const attPresent = s.attendance_present ?? 0;
                  const attPct =
                    attTotal > 0 ? Math.round((attPresent / attTotal) * 1000) / 10 : null;
                  return (
                    <tr
                      key={s.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {s.student_id}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {s.full_name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {s.email}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="text-slate-800 dark:text-slate-200">{s.department}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {s.course}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        Year {s.year} · Sec {s.section}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {attPct !== null ? `${attPct}%` : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {s.avg_marks !== null && s.avg_marks !== undefined
                          ? `${s.avg_marks}%`
                          : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openStudentProfile(s.id)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-amber-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-amber-400"
                            title="View student profile"
                            aria-label={`View profile for ${s.full_name}`}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(s)}
                                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                                title="Edit student"
                                aria-label={`Edit ${s.full_name}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(s)}
                                className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                title="Delete student"
                                aria-label={`Delete ${s.full_name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Student Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {editingStudent ? 'Update Student Record' : 'Enroll New Student'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Student ID
                  </label>
                  <input
                    type="text"
                    required
                    value={form.student_id}
                    onChange={(e) => setForm({ ...form, student_id: e.target.value })}
                    placeholder="STU-2026-015"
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
                    Phone Number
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
                    onChange={(e) => {
                      const dept = e.target.value;
                      setForm({
                        ...form,
                        department: dept,
                        course: editingStudent
                          ? form.course
                          : getSuggestedCourseForDepartment(dept),
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {mergeDepartmentOptions([form.department, ...departments]).map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Class / Degree (B.E. / B.Tech)
                  </label>
                  <select
                    value={form.course}
                    onChange={(e) => setForm({ ...form, course: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {mergeCourseOptions(form.course).map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Year
                  </label>
                  <select
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="1">Year 1</option>
                    <option value="2">Year 2</option>
                    <option value="3">Year 3</option>
                    <option value="4">Year 4</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Section
                  </label>
                  <select
                    value={form.section}
                    onChange={(e) => setForm({ ...form, section: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {Array.from(new Set([...SECTION_OPTIONS, form.section].filter(Boolean))).map(
                      (sec) => (
                        <option key={sec} value={sec}>
                          Section {sec}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    required
                    value={form.dob}
                    onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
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
                  {saving ? 'Saving...' : editingStudent ? 'Save Changes' : 'Create Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Individual Student Profile Modal */}
      {profileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {profileData ? profileData.student.full_name : 'Loading Profile...'}
                </h2>
                {profileData && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono">{profileData.student.student_id}</span>
                    {' · '}
                    {profileData.student.department}
                    {' · '}
                    Year {profileData.student.year} Sec {profileData.student.section}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {profileLoading || !profileData ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Loading student academic profile...
              </div>
            ) : (
              <div className="mt-5 space-y-6">
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Email</p>
                    <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 truncate">
                      {profileData.student.email}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Phone</p>
                    <p className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                      {profileData.student.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Date of Birth</p>
                    <p className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                      {profileData.student.dob}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Attendance Rate</p>
                    <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {profileData.attendanceSummary.percentage}% ({profileData.attendanceSummary.present + profileData.attendanceSummary.late}/{profileData.attendanceSummary.total})
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Examination Marks Transcript
                  </h3>
                  {profileData.marks.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      No examination marks recorded for this student yet.
                    </p>
                  ) : (
                    <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                          <tr>
                            <th className="px-4 py-2.5">Subject</th>
                            <th className="px-4 py-2.5 text-right">Internal</th>
                            <th className="px-4 py-2.5 text-right">Semester</th>
                            <th className="px-4 py-2.5 text-right">Total</th>
                            <th className="px-4 py-2.5 text-right">%</th>
                            <th className="px-4 py-2.5 text-right">Grade / Result</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {profileData.marks.map((m) => (
                            <tr key={m.id}>
                              <td className="px-4 py-2.5">
                                <span className="font-mono font-medium">{m.subject_code}</span> ·{' '}
                                {m.subject_name}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                {m.internal_marks}/{m.max_internal}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                {m.semester_marks}/{m.max_semester}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">
                                {m.total_marks}/{m.max_marks}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                                {m.percentage}%
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right font-medium ${
                                  m.result === 'Pass'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {m.grade} ({m.result})
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Student Record"
        description={
          deleteTarget
            ? `Permanently remove ${deleteTarget.full_name} (${deleteTarget.student_id}) along with their attendance history and marks? This cannot be undone.`
            : ''
        }
        loading={deleting}
        onConfirm={handleDeleteStudent}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
