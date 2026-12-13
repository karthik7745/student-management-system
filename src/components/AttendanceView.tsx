import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, Check, Pencil, Plus, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { mergeDepartmentOptions } from '../lib/academicCatalog.ts';
import type { AttendanceRecord, AuthUser, StudentRecord, SubjectRecord } from '../types.ts';

interface AttendanceViewProps {
  user: AuthUser;
  triggerCreate?: number;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function AttendanceView({ user, triggerCreate, onNotify }: AttendanceViewProps) {
  const canEdit = user.role === 'admin' || user.role === 'teacher';
  const todayStr = new Date().toISOString().slice(0, 10);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    present: 0,
    absent: 0,
    late: 0,
    percentage: 0,
  });
  const [loading, setLoading] = useState(true);

  // Filters
  const [dateFilter, setDateFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [studentFilter, setStudentFilter] = useState('all');

  // Roster / Reference lists for Admin/Teacher
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);

  // Bulk Marking Modal
  const [markModalOpen, setMarkModalOpen] = useState(false);
  const [markDate, setMarkDate] = useState(todayStr);
  const [markSubjectId, setMarkSubjectId] = useState('');
  const [markDeptFilter, setMarkDeptFilter] = useState('all');
  const [bulkStatusMap, setBulkStatusMap] = useState<
    Record<number, 'Present' | 'Absent' | 'Late'>
  >({});
  const [savingBulk, setSavingBulk] = useState(false);

  // Inline Edit Modal
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editStatus, setEditStatus] = useState<'Present' | 'Absent' | 'Late'>('Present');
  const [editRemarks, setEditRemarks] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (dateFilter) params.set('date', dateFilter);
      if (departmentFilter !== 'all') params.set('department', departmentFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (studentFilter !== 'all' && canEdit) params.set('student_id', studentFilter);

      const res = await apiFetch<{
        records: AttendanceRecord[];
        summary: {
          total: number;
          present: number;
          absent: number;
          late: number;
          percentage: number;
        };
      }>(`/api/attendance?${params.toString()}`);

      setRecords(res.records);
      setSummary(res.summary);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load attendance.', 'error');
    } finally {
      setLoading(false);
    }
  }, [dateFilter, departmentFilter, statusFilter, studentFilter, canEdit, onNotify]);

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance]);

  useEffect(() => {
    if (!canEdit) return;
    Promise.all([
      apiFetch<{ students: StudentRecord[]; departments: string[] }>(
        '/api/students?limit=200'
      ),
      apiFetch<{ subjects: SubjectRecord[] }>('/api/subjects'),
    ])
      .then(([sRes, subRes]) => {
        setStudents(sRes.students);
        setDepartments(sRes.departments);
        setSubjects(subRes.subjects);
      })
      .catch(() => {
        // Handled by main fetch
      });
  }, [canEdit]);

  useEffect(() => {
    if (triggerCreate && triggerCreate > 0 && canEdit) {
      openMarkModal();
    }
  }, [triggerCreate, canEdit]);

  function openMarkModal() {
    const initial: Record<number, 'Present' | 'Absent' | 'Late'> = {};
    for (const s of students) {
      initial[s.id] = 'Present';
    }
    setBulkStatusMap(initial);
    setMarkDate(todayStr);
    setMarkModalOpen(true);
  }

  async function handleBulkSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetStudents = students.filter(
      (s) => markDeptFilter === 'all' || s.department === markDeptFilter
    );
    if (targetStudents.length === 0) {
      onNotify('No students selected for attendance.', 'error');
      return;
    }

    setSavingBulk(true);
    try {
      const payload = {
        date: markDate,
        subject_id: markSubjectId ? Number(markSubjectId) : null,
        records: targetStudents.map((s) => ({
          student_id: s.id,
          status: bulkStatusMap[s.id] || 'Present',
        })),
      };
      const res = await apiFetch<{ inserted: number; skippedDuplicates: number }>(
        '/api/attendance',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      onNotify(
        `Saved ${res.inserted} attendance records${
          res.skippedDuplicates > 0
            ? ` (${res.skippedDuplicates} duplicates skipped)`
            : ''
        }.`,
        'success'
      );
      setMarkModalOpen(false);
      fetchAttendance();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to mark attendance.', 'error');
    } finally {
      setSavingBulk(false);
    }
  }

  async function handleUpdateRecord(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRecord) return;
    setSavingEdit(true);
    try {
      await apiFetch(`/api/attendance/${editingRecord.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: editStatus, remarks: editRemarks }),
      });
      onNotify('Attendance record updated.', 'success');
      setEditingRecord(null);
      fetchAttendance();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update record.', 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  const modalStudents = students.filter(
    (s) => markDeptFilter === 'all' || s.department === markDeptFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Attendance Tracking
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {user.role === 'student'
              ? 'Your personal attendance record and cumulative attendance percentage'
              : 'Record daily attendance, prevent duplicate entries, and audit history'}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openMarkModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Mark Attendance
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Records</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Present</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {summary.present}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Late</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {summary.late}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Absent</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-red-600 dark:text-red-400">
            {summary.absent}
          </p>
        </div>
        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 sm:col-span-1 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Attendance Rate</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.percentage}%
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="sr-only">Filter by date</label>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          />
        </div>
        {canEdit && (
          <>
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">All Departments</option>
              {mergeDepartmentOptions(departments).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={studentFilter}
              onChange={(e) => setStudentFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">All Students</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.student_id} · {s.full_name}
                </option>
              ))}
            </select>
          </>
        )}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="all">All Statuses</option>
          <option value="Present">Present</option>
          <option value="Late">Late</option>
          <option value="Absent">Absent</option>
        </select>
        {(dateFilter || departmentFilter !== 'all' || statusFilter !== 'all' || studentFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setDateFilter('');
              setDepartmentFilter('all');
              setStatusFilter('all');
              setStudentFilter('all');
            }}
            className="text-xs font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* History Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Department / Cohort</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Remarks</th>
                {canEdit && <th className="px-5 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={canEdit ? 6 : 5} className="px-5 py-3.5">
                      <div className="h-5 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 6 : 5} className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    No attendance records match the current filters.
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {rec.date}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {rec.student_name}
                      </div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {rec.student_code}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">
                      {rec.department} · Year {rec.year} Sec {rec.section}
                    </td>
                    <td className="px-5 py-3.5 font-medium">
                      <span
                        className={
                          rec.status === 'Present'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : rec.status === 'Late'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 dark:text-slate-400">
                      {rec.remarks || (rec.subject_code ? `${rec.subject_code}` : '—')}
                    </td>
                    {canEdit && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecord(rec);
                            setEditStatus(rec.status);
                            setEditRemarks(rec.remarks || '');
                          }}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          aria-label={`Edit attendance for ${rec.student_name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mark Roster Attendance Modal */}
      {markModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <CalendarCheck className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Record Daily Attendance
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMarkModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleBulkSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="grid grid-cols-1 gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-950/50">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Attendance Date
                  </label>
                  <input
                    type="date"
                    required
                    value={markDate}
                    onChange={(e) => setMarkDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Filter Department
                  </label>
                  <select
                    value={markDeptFilter}
                    onChange={(e) => setMarkDeptFilter(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="all">All Authorized Students</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Subject (Optional)
                  </label>
                  <select
                    value={markSubjectId}
                    onChange={(e) => setMarkSubjectId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">General Daily Roll Call</option>
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.code} · {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-4">
                {modalStudents.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    No students in this cohort.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {modalStudents.map((s) => {
                      const current = bulkStatusMap[s.id] || 'Present';
                      return (
                        <div
                          key={s.id}
                          className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {s.full_name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono">{s.student_id}</span> · {s.department} · Year {s.year} Sec {s.section}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
                            {(['Present', 'Late', 'Absent'] as const).map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  setBulkStatusMap((prev) => ({ ...prev, [s.id]: opt }))
                                }
                                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                  current === opt
                                    ? opt === 'Present'
                                      ? 'bg-emerald-600 text-white'
                                      : opt === 'Late'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-red-600 text-white'
                                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Duplicate entries for the same student and date are automatically prevented.
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setMarkModalOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingBulk || modalStudents.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] disabled:opacity-50 dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300"
                  >
                    <Check className="h-4 w-4" />
                    {savingBulk ? 'Saving...' : 'Save Roll Call'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Attendance Modal */}
      {editingRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Update Attendance
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {editingRecord.student_name} · <span className="font-mono">{editingRecord.date}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateRecord} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as 'Present' | 'Absent' | 'Late')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Absent">Absent</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Remarks
                </label>
                <input
                  type="text"
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  placeholder="Optional note..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] disabled:opacity-50 dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300"
                >
                  {savingEdit ? 'Updating...' : 'Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
