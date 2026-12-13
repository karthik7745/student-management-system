import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { AuthUser, MarksRecord, StudentRecord, SubjectRecord } from '../types.ts';

interface MarksViewProps {
  user: AuthUser;
  triggerCreate?: number;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function MarksView({ user, triggerCreate, onNotify }: MarksViewProps) {
  const canEdit = user.role === 'admin' || user.role === 'teacher';
  const [marks, setMarks] = useState<MarksRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MarksRecord | null>(null);
  const [studentId, setStudentId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [examTerm, setExamTerm] = useState('Fall 2026');
  const [internalMarks, setInternalMarks] = useState('');
  const [semesterMarks, setSemesterMarks] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchMarks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (search.trim()) params.set('search', search.trim());
      if (subjectFilter !== 'all') params.set('subject_id', subjectFilter);
      const res = await apiFetch<{ marks: MarksRecord[] }>(
        `/api/marks?${params.toString()}`
      );
      setMarks(res.marks);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load marks.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, subjectFilter, onNotify]);

  useEffect(() => {
    fetchMarks();
  }, [fetchMarks]);

  useEffect(() => {
    apiFetch<{ subjects: SubjectRecord[] }>('/api/subjects')
      .then((res) => setSubjects(res.subjects))
      .catch(() => {});

    if (canEdit) {
      apiFetch<{ students: StudentRecord[] }>('/api/students?limit=200')
        .then((res) => setStudents(res.students))
        .catch(() => {});
    }
  }, [canEdit]);

  useEffect(() => {
    if (triggerCreate && triggerCreate > 0 && canEdit) {
      openCreate();
    }
  }, [triggerCreate, canEdit]);

  function openCreate() {
    setEditing(null);
    setStudentId(students[0] ? String(students[0].id) : '');
    setSubjectId(subjects[0] ? String(subjects[0].id) : '');
    setExamTerm('Fall 2026');
    setInternalMarks('');
    setSemesterMarks('');
    setModalOpen(true);
  }

  function openEdit(m: MarksRecord) {
    setEditing(m);
    setStudentId(String(m.student_id));
    setSubjectId(String(m.subject_id));
    setExamTerm(m.exam_term);
    setInternalMarks(String(m.internal_marks));
    setSemesterMarks(String(m.semester_marks));
    setModalOpen(true);
  }

  const selectedSubject = subjects.find((s) => String(s.id) === subjectId);
  const maxInt = editing?.max_internal ?? selectedSubject?.max_internal ?? 40;
  const maxSem = editing?.max_semester ?? selectedSubject?.max_semester ?? 60;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const intVal = Number(internalMarks);
    const semVal = Number(semesterMarks);
    if (!Number.isFinite(intVal) || intVal < 0 || intVal > maxInt) {
      onNotify(`Internal marks must be between 0 and ${maxInt}.`, 'error');
      return;
    }
    if (!Number.isFinite(semVal) || semVal < 0 || semVal > maxSem) {
      onNotify(`Semester marks must be between 0 and ${maxSem}.`, 'error');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/marks/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            internal_marks: intVal,
            semester_marks: semVal,
          }),
        });
        onNotify('Updated student marks.', 'success');
      } else {
        await apiFetch('/api/marks', {
          method: 'POST',
          body: JSON.stringify({
            student_id: Number(studentId),
            subject_id: Number(subjectId),
            exam_term: examTerm,
            internal_marks: intVal,
            semester_marks: semVal,
          }),
        });
        onNotify('Recorded examination marks.', 'success');
      }
      setModalOpen(false);
      fetchMarks();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save marks.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const previewTotal =
    (Number(internalMarks) || 0) + (Number(semesterMarks) || 0);
  const previewMax = maxInt + maxSem;
  const previewPct =
    previewMax > 0 ? Math.round((previewTotal / previewMax) * 1000) / 10 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Examination Marks &amp; Results
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {user.role === 'student'
              ? 'Your official subject-wise internal, semester, and final grades'
              : 'Enter and update internal and semester examination scores with automatic grade calculation'}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Marks
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, ID, or subject..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="all">All Subjects</option>
          {subjects.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {sub.code} · {sub.name}
            </option>
          ))}
        </select>
      </div>

      {/* Marks Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Subject &amp; Term</th>
                <th className="px-5 py-3 text-right">Internal</th>
                <th className="px-5 py-3 text-right">Semester</th>
                <th className="px-5 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Percentage</th>
                <th className="px-5 py-3 text-right">Grade / Result</th>
                {canEdit && <th className="px-5 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={canEdit ? 8 : 7} className="px-5 py-3.5">
                      <div className="h-5 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : marks.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 8 : 7} className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    No examination marks recorded yet.
                  </td>
                </tr>
              ) : (
                marks.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {m.student_name}
                      </div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {m.student_code}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        <span className="font-mono">{m.subject_code}</span> · {m.subject_name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {m.exam_term}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {m.internal_marks} / {m.max_internal}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {m.semester_marks} / {m.max_semester}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {m.total_marks} / {m.max_marks}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {m.percentage}%
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-medium ${
                        m.result === 'Pass'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {m.grade} · {m.result}
                    </td>
                    {canEdit && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          aria-label={`Edit marks for ${m.student_name}`}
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

      {/* Add / Edit Marks Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {editing ? 'Update Examination Marks' : 'Enter Examination Marks'}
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
              {editing ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-950">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {editing.student_name} ({editing.student_code})
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {editing.subject_code} · {editing.subject_name} · {editing.exam_term}
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Student
                    </label>
                    <select
                      required
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.student_id} · {s.full_name} ({s.department})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Subject
                      </label>
                      <select
                        required
                        value={subjectId}
                        onChange={(e) => setSubjectId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {subjects.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.code} · {sub.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Examination Term
                      </label>
                      <input
                        type="text"
                        required
                        value={examTerm}
                        onChange={(e) => setExamTerm(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Internal Marks (Max {maxInt})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={maxInt}
                    step="0.5"
                    required
                    value={internalMarks}
                    onChange={(e) => setInternalMarks(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Semester Marks (Max {maxSem})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={maxSem}
                    step="0.5"
                    required
                    value={semesterMarks}
                    onChange={(e) => setSemesterMarks(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                <span className="text-slate-600 dark:text-slate-400">Calculated Preview</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {previewTotal} / {previewMax} ({previewPct}%)
                </span>
              </div>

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
                  {saving ? 'Saving...' : editing ? 'Update Marks' : 'Save Marks'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
