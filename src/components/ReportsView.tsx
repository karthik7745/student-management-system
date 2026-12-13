import { useCallback, useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { apiFetch, downloadCsv } from '../lib/api.ts';
import { mergeDepartmentOptions } from '../lib/academicCatalog.ts';
import type { AuthUser, MarksRecord } from '../types.ts';

interface AttendanceReportRow {
  id: number;
  student_code: string;
  full_name: string;
  department: string;
  course: string;
  year: number;
  section: string;
  total_days: number;
  present_days: number;
  late_days: number;
  absent_days: number;
  percentage: number;
  standing: string;
}

interface SubjectSummaryRow {
  code: string;
  name: string;
  department: string;
  graded_count: number;
  avg_percentage: number;
  max_percentage: number;
  min_percentage: number;
  pass_count: number;
}

interface ReportsViewProps {
  user: AuthUser;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function ReportsView({ user, onNotify }: ReportsViewProps) {
  const [activeTab, setActiveTab] = useState<'attendance' | 'marks' | 'subjects'>('attendance');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [attendanceRows, setAttendanceRows] = useState<AttendanceReportRow[]>([]);
  const [threshold, setThreshold] = useState(75);
  const [marksRows, setMarksRows] = useState<MarksRecord[]>([]);
  const [subjectSummary, setSubjectSummary] = useState<SubjectSummaryRow[]>([]);
  const [gradeDist, setGradeDist] = useState<Record<string, number>>({});

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (departmentFilter !== 'all') params.set('department', departmentFilter);

      const [attRes, marksRes] = await Promise.all([
        apiFetch<{ rows: AttendanceReportRow[]; threshold: number }>(
          `/api/reports/attendance?${params.toString()}`
        ),
        apiFetch<{
          rows: MarksRecord[];
          subjectSummary: SubjectSummaryRow[];
          gradeDistribution: Record<string, number>;
        }>(`/api/reports/marks?${params.toString()}`),
      ]);

      setAttendanceRows(attRes.rows);
      setThreshold(attRes.threshold);
      setMarksRows(marksRes.rows);
      setSubjectSummary(marksRes.subjectSummary);
      setGradeDist(marksRes.gradeDistribution);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load reports.', 'error');
    } finally {
      setLoading(false);
    }
  }, [departmentFilter, onNotify]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const departments = Array.from(
    new Set(attendanceRows.map((r) => r.department).filter(Boolean))
  );

  function handleExportCsv() {
    if (activeTab === 'attendance') {
      downloadCsv(
        'attendance-report.csv',
        [
          'Student ID',
          'Full Name',
          'Department',
          'Year',
          'Section',
          'Present',
          'Late',
          'Absent',
          'Total Days',
          'Attendance %',
          'Standing',
        ],
        attendanceRows.map((r) => [
          r.student_code,
          r.full_name,
          r.department,
          r.year,
          r.section,
          r.present_days,
          r.late_days,
          r.absent_days,
          r.total_days,
          `${r.percentage}%`,
          r.standing,
        ])
      );
    } else if (activeTab === 'marks') {
      downloadCsv(
        'marks-report.csv',
        [
          'Student ID',
          'Student Name',
          'Department',
          'Subject Code',
          'Subject Name',
          'Exam Term',
          'Internal',
          'Semester',
          'Total',
          'Max Marks',
          'Percentage',
          'Grade',
          'Result',
        ],
        marksRows.map((m) => [
          m.student_code,
          m.student_name,
          m.department,
          m.subject_code,
          m.subject_name,
          m.exam_term,
          m.internal_marks,
          m.semester_marks,
          m.total_marks,
          m.max_marks,
          `${m.percentage}%`,
          m.grade,
          m.result,
        ])
      );
    } else {
      downloadCsv(
        'subject-performance-report.csv',
        [
          'Subject Code',
          'Subject Name',
          'Department',
          'Graded Students',
          'Average %',
          'Highest %',
          'Lowest %',
          'Pass Count',
        ],
        subjectSummary.map((s) => [
          s.code,
          s.name,
          s.department,
          s.graded_count,
          `${s.avg_percentage}%`,
          `${s.max_percentage}%`,
          `${s.min_percentage}%`,
          s.pass_count,
        ])
      );
    }
    onNotify('CSV report downloaded.', 'success');
  }

  const totalGraded = Object.values(gradeDist).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Academic Reports &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Attendance compliance, examination transcripts, and subject-level analytics
          </p>
        </div>
        <div className="no-print flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F6E4B4] px-3.5 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Report Tabs + Department Filter */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              ['attendance', 'Attendance Report'],
              ['marks', 'Marks Report'],
              ['subjects', 'Subject Performance'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === key
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {user.role !== 'student' && (
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All Departments</option>
            {mergeDepartmentOptions(departments).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Grade Distribution Chart */}
      {totalGraded > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Grade Distribution ({totalGraded} Graded Entries)
            </h2>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-3">
            {Object.entries(gradeDist).map(([grade, count]) => {
              const pct = totalGraded > 0 ? Math.round((count / totalGraded) * 100) : 0;
              return (
                <div key={grade} className="space-y-1.5 text-center">
                  <div className="flex h-20 items-end justify-center rounded-lg bg-slate-50 p-1.5 dark:bg-slate-950">
                    <div
                      className={`w-full max-w-[28px] rounded-t ${
                        grade === 'F'
                          ? 'bg-red-500'
                          : grade === 'A+' || grade === 'A'
                            ? 'bg-emerald-600'
                            : 'bg-amber-500 dark:bg-amber-400'
                      }`}
                      style={{ height: `${Math.max(count > 0 ? 12 : 0, pct)}%` }}
                    />
                  </div>
                  <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {grade}
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {count}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Report Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          {activeTab === 'attendance' && (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-5 py-3">Student ID</th>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Department &amp; Cohort</th>
                  <th className="px-5 py-3 text-right">Present</th>
                  <th className="px-5 py-3 text-right">Late</th>
                  <th className="px-5 py-3 text-right">Absent</th>
                  <th className="px-5 py-3 text-right">Rate</th>
                  <th className="px-5 py-3 text-right">Policy ({threshold}%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-slate-500">
                      Loading report...
                    </td>
                  </tr>
                ) : attendanceRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                      No attendance data available.
                    </td>
                  </tr>
                ) : (
                  attendanceRows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3 font-mono text-xs">{r.student_code}</td>
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                        {r.full_name}
                      </td>
                      <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                        {r.department} · Y{r.year} {r.section}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        {r.present_days}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        {r.late_days}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        {r.absent_days}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums">
                        {r.percentage}%
                      </td>
                      <td
                        className={`px-5 py-3 text-right text-xs font-medium ${
                          r.standing === 'Good Standing'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : r.standing === 'Below Threshold'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-500'
                        }`}
                      >
                        {r.standing}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'marks' && (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Subject</th>
                  <th className="px-5 py-3">Term</th>
                  <th className="px-5 py-3 text-right">Internal</th>
                  <th className="px-5 py-3 text-right">Semester</th>
                  <th className="px-5 py-3 text-right">Total</th>
                  <th className="px-5 py-3 text-right">%</th>
                  <th className="px-5 py-3 text-right">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {marksRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                      No examination marks available.
                    </td>
                  </tr>
                ) : (
                  marksRows.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3">
                        <span className="font-mono text-xs text-slate-500">{m.student_code}</span>{' '}
                        · <span className="font-medium">{m.student_name}</span>
                      </td>
                      <td className="px-5 py-3">
                        <span className="font-mono text-xs">{m.subject_code}</span> ·{' '}
                        {m.subject_name}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500">{m.exam_term}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        {m.internal_marks}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        {m.semester_marks}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-medium">
                        {m.total_marks}/{m.max_marks}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        {m.percentage}%
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-medium ${
                          m.result === 'Pass'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {m.grade} ({m.result})
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'subjects' && (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-5 py-3">Code</th>
                  <th className="px-5 py-3">Subject Name</th>
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3 text-right">Graded</th>
                  <th className="px-5 py-3 text-right">Mean %</th>
                  <th className="px-5 py-3 text-right">Highest</th>
                  <th className="px-5 py-3 text-right">Lowest</th>
                  <th className="px-5 py-3 text-right">Pass Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {subjectSummary.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                      No subject performance data available.
                    </td>
                  </tr>
                ) : (
                  subjectSummary.map((s) => {
                    const passRate =
                      s.graded_count > 0
                        ? Math.round((s.pass_count / s.graded_count) * 100)
                        : 0;
                    return (
                      <tr key={s.code} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3 font-mono text-xs font-semibold">{s.code}</td>
                        <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                          {s.name}
                        </td>
                        <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                          {s.department}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {s.graded_count}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums">
                          {s.avg_percentage}%
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {s.max_percentage}%
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">
                          {s.min_percentage}%
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {passRate}%
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
