import { useEffect, useState } from 'react';
import { AlertTriangle, Moon, Sun, Trash2, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  AuthUser,
  InstitutionSettings,
  StudentRecord,
  TeacherRecord,
} from '../types.ts';

interface ProfileSettingsViewProps {
  mode: 'profile' | 'settings';
  user: AuthUser;
  darkMode: boolean;
  onToggleTheme: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onResetAll: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function ProfileSettingsView({
  mode,
  user,
  darkMode,
  onToggleTheme,
  onUserUpdated,
  onResetAll,
  onNotify,
}: ProfileSettingsViewProps) {
  const [studentProfile, setStudentProfile] = useState<StudentRecord | null>(null);
  const [teacherProfile, setTeacherProfile] = useState<TeacherRecord | null>(null);

  const [name, setName] = useState(user.name);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [settings, setSettings] = useState<InstitutionSettings>({
    institution_name: 'Alderbrook University',
    academic_term: 'Fall 2026',
    passing_percentage: '40',
    attendance_threshold: '75',
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    apiFetch<{
      user: AuthUser;
      studentProfile: StudentRecord | null;
      teacherProfile: TeacherRecord | null;
    }>('/api/auth/profile')
      .then((res) => {
        setStudentProfile(res.studentProfile);
        setTeacherProfile(res.teacherProfile);
      })
      .catch(() => {});

    apiFetch<{ settings: InstitutionSettings }>('/api/settings')
      .then((res) => setSettings(res.settings))
      .catch(() => {});
  }, []);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          currentPassword: newPassword ? currentPassword : '',
          newPassword: newPassword || '',
        }),
      });
      onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      onNotify('Profile updated successfully.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await apiFetch<{ settings: InstitutionSettings }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(res.settings);
      onNotify('Institution settings saved.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  }

  if (mode === 'profile') {
    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            My Profile
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Account details, academic affiliation, and password security
          </p>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Full Name</p>
              <p className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                {user.name}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Email</p>
              <p className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                {user.email}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Role</p>
              <p className="mt-1 capitalize font-medium text-slate-900 dark:text-slate-100">
                {user.role}
              </p>
            </div>
          </div>

          {studentProfile && (
            <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-4 text-sm dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Student ID</p>
                <p className="mt-1 font-mono font-medium">{studentProfile.student_id}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Department</p>
                <p className="mt-1">{studentProfile.department}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Program</p>
                <p className="mt-1">{studentProfile.course}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Cohort</p>
                <p className="mt-1">
                  Year {studentProfile.year} · Sec {studentProfile.section}
                </p>
              </div>
            </div>
          )}

          {teacherProfile && (
            <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-4 text-sm dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Faculty Code</p>
                <p className="mt-1 font-mono font-medium">{teacherProfile.teacher_code}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Department</p>
                <p className="mt-1">{teacherProfile.department}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Designation</p>
                <p className="mt-1">{teacherProfile.designation}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Specialization</p>
                <p className="mt-1">{teacherProfile.specialization || '—'}</p>
              </div>
            </div>
          )}
        </section>

        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Update Name or Password
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Display Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Current Password (required to change password)
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                New Password (min. 8 characters)
              </label>
              <input
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Leave blank to keep unchanged"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] disabled:opacity-50 dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Appearance preferences and institutional grading &amp; attendance policies
        </p>
      </div>

      <section className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Interface Theme
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Switch between light workspace and dark mode.
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {darkMode ? 'Light Mode' : 'Dark Mode'}
        </button>
      </section>

      {user.role === 'admin' ? (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Institution Academic Policies
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Institution Name
              </label>
              <input
                type="text"
                required
                value={settings.institution_name}
                onChange={(e) =>
                  setSettings({ ...settings, institution_name: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Active Academic Term
              </label>
              <input
                type="text"
                required
                value={settings.academic_term}
                onChange={(e) =>
                  setSettings({ ...settings, academic_term: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Minimum Passing Percentage (%)
              </label>
              <input
                type="number"
                min={1}
                max={95}
                required
                value={settings.passing_percentage}
                onChange={(e) =>
                  setSettings({ ...settings, passing_percentage: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Attendance Compliance Threshold (%)
              </label>
              <input
                type="number"
                min={10}
                max={100}
                required
                value={settings.attendance_threshold}
                onChange={(e) =>
                  setSettings({ ...settings, attendance_threshold: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-lg bg-[#F6E4B4] px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-[#EED38B] disabled:opacity-50 dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300"
            >
              {savingSettings ? 'Saving...' : 'Save Policy Settings'}
            </button>
          </div>
        </form>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Academic Policy Reference
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Active Term</p>
              <p className="mt-1 font-medium">{settings.academic_term}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Passing Threshold</p>
              <p className="mt-1 font-mono font-medium">{settings.passing_percentage}%</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Required Attendance</p>
              <p className="mt-1 font-mono font-medium">{settings.attendance_threshold}%</p>
            </div>
          </div>
        </section>
      )}

      {user.role === 'admin' && (
        <section className="flex flex-col gap-4 rounded-xl border border-red-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/50 dark:bg-slate-900">
          <div>
            <h2 className="text-base font-semibold text-red-700 dark:text-red-400">
              Delete All Records &amp; Reset System
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Permanently erase all students, teachers, admin accounts, subjects, attendance, and marks to start fresh.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setResetPassword('');
              setResetModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-4 w-4" />
            Delete All Data
          </button>
        </section>
      )}

      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Confirm Complete Database Reset
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    This will delete all students, teachers, administrators, subjects, attendance, and marks, and return to the initial setup screen.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setResetting(true);
                try {
                  await apiFetch('/api/users/reset-all', {
                    method: 'POST',
                    body: JSON.stringify({ password: resetPassword }),
                  });
                  setResetModalOpen(false);
                  onResetAll();
                } catch (err) {
                  onNotify(
                    err instanceof Error ? err.message : 'Failed to reset database.',
                    'error'
                  );
                } finally {
                  setResetting(false);
                }
              }}
              className="mt-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Enter Administrator Password to Confirm
                </label>
                <input
                  type="password"
                  required
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="Your current admin password"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {resetting ? 'Deleting...' : 'Delete Everything'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
