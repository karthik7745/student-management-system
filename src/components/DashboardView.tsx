import { useEffect, useState } from 'react';
import { ArrowRight, BarChart3, CalendarCheck, GraduationCap, Users } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { ActivityItem, AuthUser, NavSection } from '../types.ts';

interface DashboardResponse {
  role: 'admin' | 'teacher' | 'student';
  kpis: {
    totalStudents: number;
    totalTeachers: number;
    totalSubjects: number;
    todayAttendancePct?: number;
    todayAttendanceMarked?: number;
    attendanceReferenceDate?: string;
    todayAttendance?: string;
    overallAttendancePct?: number;
    averageMarks: number;
  };
  attendanceChart: Array<{
    label: string;
    date?: string;
    presentPct: number;
    present?: number;
    late?: number;
    absent?: number;
    status?: string;
  }>;
  performanceChart: Array<{
    code: string;
    name: string;
    avg_percentage?: number | null;
    percentage?: number;
    grade?: string;
    submissions?: number;
  }>;
  recentActivities: ActivityItem[];
}

interface DashboardViewProps {
  user: AuthUser;
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({ user, onNavigate }: DashboardViewProps) {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardResponse>('/api/reports/dashboard')
      .then((res) => {
        if (active) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
          <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
        {error || 'Dashboard metrics unavailable.'}
      </div>
    );
  }

  const isStudent = user.role === 'student';

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {isStudent ? `Academic Overview · ${user.name}` : 'Institutional Overview'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {isStudent
              ? 'Live attendance rate, examination results, and enrolled coursework.'
              : 'Live enrollment counts, attendance trends, and academic performance across departments.'}
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="capitalize">{user.role} Workspace</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {new Date().toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
        </div>
      </div>

      {/* KPI Strip */}
      <div
        className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
          isStudent ? 'xl:grid-cols-4' : 'xl:grid-cols-5'
        }`}
      >
        {!isStudent && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Total Students</span>
              <GraduationCap className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {data.kpis.totalStudents}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400"
            >
              View roster <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}

        {!isStudent && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Total Faculty</span>
              <Users className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {data.kpis.totalTeachers}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('teachers')}
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400"
            >
              View faculty <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{isStudent ? 'Enrolled Subjects' : 'Total Subjects'}</span>
            <BarChart3 className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {data.kpis.totalSubjects}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('subjects')}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400"
          >
            View subjects <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{isStudent ? 'My Attendance Rate' : "Today's Attendance"}</span>
            <CalendarCheck className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {isStudent
              ? `${data.kpis.overallAttendancePct ?? 0}%`
              : `${data.kpis.todayAttendancePct ?? 0}%`}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {isStudent
              ? `Today: ${data.kpis.todayAttendance || 'Not Marked'}`
              : data.kpis.todayAttendanceMarked
                ? `${data.kpis.todayAttendanceMarked} marked today`
                : data.kpis.attendanceReferenceDate
                  ? `Latest: ${data.kpis.attendanceReferenceDate}`
                  : 'No attendance logged'}
          </p>
        </div>

        {isStudent && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Today Status</span>
              <CalendarCheck className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-3 text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {data.kpis.todayAttendance || 'Not Marked'}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400"
            >
              Attendance log <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{isStudent ? 'My Average Marks' : 'Average Marks'}</span>
            <BarChart3 className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {data.kpis.averageMarks}%
          </p>
          <button
            type="button"
            onClick={() => onNavigate('marks')}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400"
          >
            View marks <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Attendance Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Attendance Trend
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Recent daily attendance percentage across last 7 recorded sessions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400 whitespace-nowrap shrink-0"
            >
              Details
            </button>
          </div>

          {data.attendanceChart.length === 0 ? (
            <div className="mt-8 flex h-44 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 text-center dark:border-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No attendance sessions recorded yet.
              </p>
            </div>
          ) : (
            <div className="mt-6">
              <div className="grid h-48 grid-cols-7 items-end gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
                {data.attendanceChart.map((bar, idx) => {
                  const pct = Math.max(4, Math.min(100, bar.presentPct));
                  return (
                    <div
                      key={`${bar.label}-${idx}`}
                      className="group flex h-full flex-col items-center justify-end gap-2"
                    >
                      <span className="font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-300">
                        {bar.presentPct}%
                      </span>
                      <div className="flex w-full max-w-[36px] flex-1 items-end">
                        <div
                          className="w-full rounded-t-md bg-amber-500 transition-all duration-200 group-hover:bg-amber-400 dark:bg-amber-400 dark:group-hover:bg-amber-300"
                          style={{ height: `${pct}%` }}
                          title={`${bar.date || bar.label}: ${bar.presentPct}%`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 grid grid-cols-7 gap-3 text-center">
                {data.attendanceChart.map((bar, idx) => (
                  <span
                    key={`lbl-${bar.label}-${idx}`}
                    className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400"
                  >
                    {bar.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Academic Performance Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Subject Academic Performance
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isStudent
                  ? 'Your score percentage by enrolled subject'
                  : 'Mean examination percentage by course'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400 whitespace-nowrap shrink-0"
            >
              Full Report
            </button>
          </div>

          {data.performanceChart.length === 0 ? (
            <div className="mt-8 flex h-44 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 text-center dark:border-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No examination marks recorded yet.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-3.5">
              {data.performanceChart.map((item) => {
                const value =
                  typeof item.percentage === 'number'
                    ? item.percentage
                    : item.avg_percentage ?? 0;
                const barWidth = Math.max(0, Math.min(100, value));
                return (
                  <div key={item.code} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 truncate pr-4">
                        <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {item.code}
                        </span>
                        <span className="truncate text-slate-500 dark:text-slate-400">
                          {item.name}
                        </span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                        {value}%{item.grade ? ` · ${item.grade}` : ''}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          value >= 75
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : value >= 50
                              ? 'bg-amber-500 dark:bg-amber-400'
                              : 'bg-amber-600 dark:bg-amber-500'
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Activities */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Recent Portal Activity
          </h2>
        </div>

        {data.recentActivities.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No recent activity logged yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {data.recentActivities.map((act) => (
              <div
                key={act.id}
                className="flex flex-col gap-1 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-sm text-slate-800 dark:text-slate-200">
                  {act.summary}
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  <span>{act.actor_name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{act.actor_role}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {act.created_at.replace('T', ' ').slice(0, 16)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
