import { useEffect, useState } from 'react';
import { Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import {
  ENGINEERING_DEPARTMENTS,
  SECTION_OPTIONS,
  getSuggestedCourseForDepartment,
  mergeCourseOptions,
} from '../lib/academicCatalog.ts';
import type { AuthUser } from '../types.ts';

interface AuthPortalProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

function GraduationEmblem() {
  return (
    <div className="relative mx-auto flex h-36 w-52 items-center justify-center">
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(245,196,81,0.22)_0%,transparent_70%)] dark:bg-[radial-gradient(circle,rgba(245,196,81,0.14)_0%,transparent_70%)]"
      />
      <svg
        viewBox="0 0 220 150"
        className="relative h-32 w-48 drop-shadow-sm"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Rolled Diploma Scroll */}
        <g transform="rotate(24 92 98)">
          <rect x="40" y="84" width="104" height="24" rx="12" fill="#F5E9C8" />
          <path
            d="M40 96 C40 89, 46 84, 52 84 L132 84 C126 84, 120 89, 120 96 C120 103, 126 108, 132 108 L52 108 C46 108, 40 103, 40 96 Z"
            fill="#EFE0B7"
          />
          <ellipse cx="136" cy="96" rx="8" ry="12" fill="#E4CFA0" />
          <ellipse cx="136" cy="96" rx="4.5" ry="7" fill="#CBB27A" />
          {/* Red Ribbon & Gold Seal */}
          <path d="M68 84 L79 84 L79 108 L68 108 Z" fill="#991B1B" />
          <path d="M70 106 L64 123 L72 117 L76 125 L80 106 Z" fill="#B91C1C" />
          <path d="M76 106 L80 124 L84 117 L90 122 L83 106 Z" fill="#7F1D1D" />
          <circle cx="75" cy="96" r="10.5" fill="#F59E0B" />
          <circle cx="75" cy="96" r="7.5" fill="#FBBF24" />
        </g>

        {/* Graduation Cap Base */}
        <path
          d="M62 52 L62 84 C62 93, 86 100, 112 100 C138 100, 160 93, 160 84 L160 52 Z"
          fill="#171717"
        />
        <path
          d="M112 52 L112 100 C138 100, 160 93, 160 84 L160 52 Z"
          fill="#0F0F0F"
        />

        {/* Mortarboard Top */}
        <polygon points="111,18 198,38 111,62 24,38" fill="#1F1F1F" />
        <polygon points="24,38 111,62 111,68 24,44" fill="#121212" />
        <polygon points="198,38 111,62 111,68 198,44" fill="#0A0A0A" />

        {/* Gold Button & Tassel */}
        <ellipse cx="111" cy="39" rx="7" ry="4" fill="#FBBF24" />
        <path
          d="M111 39 L146 47 L146 104"
          stroke="#F59E0B"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M141 103 L151 103 L153 128 L139 128 Z"
          fill="#EAB308"
        />
        <line x1="143" y1="108" x2="142" y2="128" stroke="#CA8A04" strokeWidth="1.2" />
        <line x1="146" y1="108" x2="146" y2="128" stroke="#CA8A04" strokeWidth="1.2" />
        <line x1="149" y1="108" x2="150" y2="128" stroke="#CA8A04" strokeWidth="1.2" />
      </svg>
    </div>
  );
}

export function AuthPortal({
  darkMode,
  onToggleTheme,
  onAuthenticated,
}: AuthPortalProps) {
  const [checkingBootstrap, setCheckingBootstrap] = useState(true);
  const [adminExists, setAdminExists] = useState(true);
  const [envPasscodeRequired, setEnvPasscodeRequired] = useState(false);
  const [mode, setMode] = useState<'login' | 'register' | 'setup'>('login');

  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Bootstrap Admin setup state
  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupPasscode, setSetupPasscode] = useState('');
  const [seedSampleData, setSeedSampleData] = useState(false);
  const [sampleAccountPassword, setSampleAccountPassword] = useState('');

  // Student public registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regStudentId, setRegStudentId] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regDepartment, setRegDepartment] = useState('Computer Science & Engineering (CSE)');
  const [regCourse, setRegCourse] = useState('B.E. Computer Science & Engineering');
  const [regYear, setRegYear] = useState('1');
  const [regSection, setRegSection] = useState('A');
  const [regDob, setRegDob] = useState('2006-05-15');

  useEffect(() => {
    let active = true;
    apiFetch<{ adminExists: boolean; envPasscodeConfigured: boolean }>(
      '/api/auth/bootstrap-status'
    )
      .then((res) => {
        if (!active) return;
        setAdminExists(res.adminExists);
        setEnvPasscodeRequired(res.envPasscodeConfigured);
        if (!res.adminExists) {
          setMode('setup');
        }
      })
      .catch(() => {
        if (active) setAdminExists(true);
      })
      .finally(() => {
        if (active) setCheckingBootstrap(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBootstrapAdmin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>(
        '/api/auth/bootstrap-admin',
        {
          method: 'POST',
          body: JSON.stringify({
            name: setupName,
            email: setupEmail,
            password: setupPassword,
            passcode: setupPasscode || undefined,
            seedSampleData,
            sampleAccountPassword: sampleAccountPassword || undefined,
          }),
        }
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStudentRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            role: 'student',
            name: regName,
            email: regEmail,
            password: regPassword,
            student_id: regStudentId,
            phone: regPhone,
            department: regDepartment,
            course: regCourse,
            year: Number(regYear),
            section: regSection,
            dob: regDob,
          }),
        }
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    'w-full rounded-lg border border-transparent bg-[#E6E7E9] px-4 py-3 text-sm text-neutral-900 placeholder:text-neutral-500 transition-colors focus:border-amber-500/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400/30 dark:bg-neutral-800 dark:text-neutral-100 dark:placeholder:text-neutral-400 dark:focus:border-amber-400/70 dark:focus:bg-neutral-800';

  const compactInputClass =
    'mt-1 w-full rounded-lg border border-transparent bg-[#E6E7E9] px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-500 transition-colors focus:border-amber-500/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-400/30 dark:bg-neutral-800 dark:text-neutral-100 dark:placeholder:text-neutral-400 dark:focus:border-amber-400/70 dark:focus:bg-neutral-800';

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#FBE2A4] via-[#F9D887] to-[#F6CD72] px-4 py-10 dark:from-[#0C0B09] dark:via-[#16130D] dark:to-[#0C0B09]">
      {/* Theme Toggle */}
      <div className="fixed right-5 top-5 z-20">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-900/15 bg-white/85 text-neutral-800 backdrop-blur-sm transition-colors hover:bg-white dark:border-neutral-700 dark:bg-neutral-900/90 dark:text-amber-300 dark:hover:bg-neutral-800"
          aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Centered Card */}
      <div
        className={`w-full ${
          mode === 'login' ? 'max-w-[430px]' : 'max-w-[520px]'
        } rounded-xl border border-amber-200/70 bg-white px-8 py-10 shadow-[0_24px_60px_rgba(120,86,18,0.14)] dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-none sm:px-10`}
      >
        <GraduationEmblem />

        {checkingBootstrap ? (
          <div className="mt-6 space-y-4">
            <div className="mx-auto h-6 w-40 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
            <div className="h-11 w-full animate-pulse rounded-lg bg-neutral-100 dark:bg-neutral-800/70" />
            <div className="h-11 w-full animate-pulse rounded-lg bg-neutral-100 dark:bg-neutral-800/70" />
            <div className="mx-auto h-11 w-48 animate-pulse rounded-lg bg-amber-100 dark:bg-neutral-800" />
          </div>
        ) : (
          <div className="mt-3">
            <h1 className="text-center text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
              {mode === 'setup'
                ? 'Initialize Administrator'
                : mode === 'register'
                  ? 'Student Registration'
                  : 'Student & Portal Login'}
            </h1>
            <p className="mt-1.5 text-center text-xs text-neutral-500 dark:text-neutral-400">
              {mode === 'setup'
                ? 'Alderbrook University · First-Run Setup'
                : mode === 'register'
                  ? 'Alderbrook University · New Student Enrollment'
                  : 'Alderbrook University · Admin, Faculty & Student Access'}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="mt-7 space-y-4">
                <div>
                  <label htmlFor="login-email" className="sr-only">
                    Edu Email ID
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="Edu Email ID"
                    className={inputClass}
                  />
                </div>

                <div className="relative">
                  <label htmlFor="login-password" className="sr-only">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Password"
                    className={`${inputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="mx-auto block w-full max-w-[240px] rounded-lg bg-[#F6E4B4] px-6 py-3 text-sm font-bold text-neutral-950 transition-colors hover:bg-[#EED38B] disabled:opacity-50 dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300"
                  >
                    {submitting ? 'Signing In...' : 'Log In'}
                  </button>
                </div>

                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => setShowForgotHelp((v) => !v)}
                    className="text-xs font-medium text-[#C89D3C] transition-colors hover:text-[#9D771E] dark:text-amber-400 dark:hover:text-amber-300"
                  >
                    Forgot Password?
                  </button>
                </div>

                {showForgotHelp && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-center text-xs leading-relaxed text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800/80 dark:text-neutral-300">
                    Contact your institution administrator to reset your password in User Management, or update it anytime in Profile after signing in.
                  </div>
                )}
              </form>
            )}

            {mode === 'setup' && (
              <form onSubmit={handleBootstrapAdmin} className="mt-6 space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Administrator Name
                  </label>
                  <input
                    type="text"
                    required
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    placeholder="Dr. Clara Vance"
                    className={compactInputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Edu Email ID
                  </label>
                  <input
                    type="email"
                    required
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    placeholder="admin@alderbrook.edu"
                    className={compactInputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Administrator Password (min. 8 characters)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Create password"
                      className={`${compactInputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-[55%] -translate-y-1/2 rounded p-1 text-neutral-500 hover:text-neutral-800 dark:text-neutral-400"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {envPasscodeRequired && (
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Server Setup Passcode
                    </label>
                    <input
                      type="password"
                      required
                      value={setupPasscode}
                      onChange={(e) => setSetupPasscode(e.target.value)}
                      placeholder="Enter ADMIN_PASSCODE"
                      className={compactInputClass}
                    />
                  </div>
                )}

                <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={seedSampleData}
                      onChange={(e) => setSeedSampleData(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                      Load sample campus records (10 students, 4 faculty, 6 subjects, attendance &amp; marks)
                    </span>
                  </label>

                  {seedSampleData && (
                    <div className="mt-2.5">
                      <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                        Optional Demo Teacher/Student Password (min. 8 chars)
                      </label>
                      <input
                        type="password"
                        minLength={8}
                        value={sampleAccountPassword}
                        onChange={(e) => setSampleAccountPassword(e.target.value)}
                        placeholder="Leave blank to skip demo logins"
                        className={compactInputClass}
                      />
                      <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                        Creates logins for e.vance@alderbrook.edu (Teacher) and maya.lin@alderbrook.edu (Student).
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-lg bg-[#F6E4B4] px-6 py-3 text-sm font-bold text-neutral-950 transition-colors hover:bg-[#EED38B] disabled:opacity-50 dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300"
                  >
                    {submitting ? 'Creating Administrator...' : 'Claim Admin & Enter Portal'}
                  </button>
                </div>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleStudentRegister} className="mt-6 space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Student ID
                    </label>
                    <input
                      type="text"
                      required
                      value={regStudentId}
                      onChange={(e) => setRegStudentId(e.target.value)}
                      placeholder="STU-2026-011"
                      className={`${compactInputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Jordan Lee"
                      className={compactInputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Edu Email ID
                    </label>
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="jordan.lee@alderbrook.edu"
                      className={compactInputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+1 555-310-0011"
                      className={compactInputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Department / Branch
                    </label>
                    <select
                      value={regDepartment}
                      onChange={(e) => {
                        const dept = e.target.value;
                        setRegDepartment(dept);
                        setRegCourse(getSuggestedCourseForDepartment(dept));
                      }}
                      className={compactInputClass}
                    >
                      {ENGINEERING_DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Class / Degree (B.E. / B.Tech)
                    </label>
                    <select
                      value={regCourse}
                      onChange={(e) => setRegCourse(e.target.value)}
                      className={compactInputClass}
                    >
                      {mergeCourseOptions(regCourse).map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Year
                    </label>
                    <select
                      value={regYear}
                      onChange={(e) => setRegYear(e.target.value)}
                      className={compactInputClass}
                    >
                      <option value="1">Year 1</option>
                      <option value="2">Year 2</option>
                      <option value="3">Year 3</option>
                      <option value="4">Year 4</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Section
                    </label>
                    <select
                      value={regSection}
                      onChange={(e) => setRegSection(e.target.value)}
                      className={compactInputClass}
                    >
                      {SECTION_OPTIONS.map((sec) => (
                        <option key={sec} value={sec}>
                          Section {sec}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Birth Date
                    </label>
                    <input
                      type="date"
                      required
                      value={regDob}
                      onChange={(e) => setRegDob(e.target.value)}
                      className={compactInputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Password (min. 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create your portal password"
                    className={compactInputClass}
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-lg bg-[#F6E4B4] px-6 py-3 text-sm font-bold text-neutral-950 transition-colors hover:bg-[#EED38B] disabled:opacity-50 dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300"
                  >
                    {submitting ? 'Registering...' : 'Create Student Account'}
                  </button>
                </div>
              </form>
            )}

            {/* Bottom Divider & Mode Switch */}
            <div className="mt-7 border-t border-neutral-300 pt-5 text-center dark:border-neutral-800">
              {adminExists ? (
                mode === 'login' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setShowForgotHelp(false);
                      setMode('register');
                    }}
                    className="text-xs font-medium text-neutral-600 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200"
                  >
                    New student? Register for portal access
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setMode('login');
                    }}
                    className="text-xs font-medium text-[#C89D3C] transition-colors hover:text-[#9D771E] dark:text-amber-400 dark:hover:text-amber-300"
                  >
                    Already have an account? Back to Login
                  </button>
                )
              ) : (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Public registration unlocks after administrator setup.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
