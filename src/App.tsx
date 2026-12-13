import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { AuthPortal } from './components/AuthPortal.tsx';
import { AttendanceView } from './components/AttendanceView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { MarksView } from './components/MarksView.tsx';
import { ProfileSettingsView } from './components/ProfileSettingsView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { StudentsView } from './components/StudentsView.tsx';
import { SubjectsView } from './components/SubjectsView.tsx';
import { TeachersView } from './components/TeachersView.tsx';
import { UsersView } from './components/UsersView.tsx';
import { setAuthToken } from './lib/api.ts';
import type { AuthUser, NavSection, UserRole } from './types.ts';

interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'teacher', 'student'] },
  { id: 'students', label: 'Students', icon: GraduationCap, roles: ['admin', 'teacher'] },
  { id: 'teachers', label: 'Teachers', icon: Users, roles: ['admin', 'teacher'] },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck, roles: ['admin', 'teacher', 'student'] },
  { id: 'marks', label: 'Marks', icon: Award, roles: ['admin', 'teacher', 'student'] },
  { id: 'subjects', label: 'Subjects', icon: BookOpen, roles: ['admin', 'teacher', 'student'] },
  { id: 'reports', label: 'Reports', icon: BarChart3, roles: ['admin', 'teacher', 'student'] },
  { id: 'users', label: 'User Management', icon: ShieldCheck, roles: ['admin'] },
  { id: 'profile', label: 'Profile', icon: UserCircle, roles: ['admin', 'teacher', 'student'] },
  { id: 'settings', label: 'Settings', icon: Settings, roles: ['admin', 'teacher', 'student'] },
];

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sms_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error';
  } | null>(null);

  const [createTrigger, setCreateTrigger] = useState(0);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('sms_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    setActiveNav('dashboard');
    setMobileMenuOpen(false);
  }

  if (!user) {
    return (
      <AuthPortal
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((v) => !v)}
        onAuthenticated={(authUser) => {
          setUser(authUser);
          setActiveNav('dashboard');
        }}
      />
    );
  }

  const visibleNavItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentNavConfig =
    visibleNavItems.find((i) => i.id === activeNav) ?? visibleNavItems[0];

  const primaryActionLabel =
    activeNav === 'students' && user.role === 'admin'
      ? 'Add Student'
      : activeNav === 'teachers' && user.role === 'admin'
        ? 'Add Faculty'
        : activeNav === 'subjects' && user.role === 'admin'
          ? 'Add Subject'
          : activeNav === 'attendance' && (user.role === 'admin' || user.role === 'teacher')
            ? 'Mark Attendance'
            : activeNav === 'marks' && (user.role === 'admin' || user.role === 'teacher')
              ? 'Add Marks'
              : activeNav === 'users' && user.role === 'admin'
                ? 'Create User'
                : null;

  return (
    <div className="min-h-screen bg-[#FBF9F4] text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100 lg:flex">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-neutral-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-neutral-200 bg-white transition-transform duration-200 dark:border-neutral-800 dark:bg-neutral-900 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-neutral-200 px-6 dark:border-neutral-800">
          <span className="text-lg font-bold tracking-tight text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
            Alderbrook
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 lg:hidden dark:hover:bg-neutral-800"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#FDF4DC] text-neutral-950 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800/60 dark:hover:text-neutral-100'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-amber-700 dark:text-amber-400' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-neutral-200 p-4 dark:border-neutral-800">
          <div className="mb-3 px-2">
            <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
              {user.name}
            </p>
            <p className="mt-0.5 truncate text-xs text-neutral-500 dark:text-neutral-400">
              <span className="capitalize">{user.role}</span> · {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-neutral-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:text-neutral-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-neutral-200 bg-white/95 px-6 backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-900/95">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-neutral-600 hover:bg-neutral-100 lg:hidden dark:text-neutral-300 dark:hover:bg-neutral-800"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-neutral-400 dark:text-neutral-500">Alderbrook</span>
              <span className="text-neutral-400 dark:text-neutral-600">/</span>
              <span className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                {currentNavConfig.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-amber-300 dark:hover:bg-neutral-700"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {primaryActionLabel && (
              <button
                type="button"
                onClick={() => setCreateTrigger((c) => c + 1)}
                className="rounded-lg bg-[#F6E4B4] px-4 py-2 text-xs font-semibold text-neutral-950 hover:bg-[#EED38B] dark:bg-amber-400 dark:text-neutral-950 dark:hover:bg-amber-300 whitespace-nowrap shrink-0"
              >
                {primaryActionLabel}
              </button>
            )}
          </div>
        </header>

        {/* Feedback Banner */}
        {toast && (
          <div className="no-print px-6 pt-4">
            <div
              role="status"
              className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
                toast.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-4 rounded p-1 hover:bg-black/5 dark:hover:bg-white/10"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Viewport Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-6 lg:p-8">
          {activeNav === 'dashboard' && (
            <DashboardView user={user} onNavigate={setActiveNav} />
          )}
          {activeNav === 'students' && user.role !== 'student' && (
            <StudentsView
              user={user}
              triggerCreate={createTrigger}
              onNotify={notify}
            />
          )}
          {activeNav === 'teachers' && user.role !== 'student' && (
            <TeachersView
              user={user}
              triggerCreate={createTrigger}
              onNotify={notify}
            />
          )}
          {activeNav === 'attendance' && (
            <AttendanceView
              user={user}
              triggerCreate={createTrigger}
              onNotify={notify}
            />
          )}
          {activeNav === 'marks' && (
            <MarksView
              user={user}
              triggerCreate={createTrigger}
              onNotify={notify}
            />
          )}
          {activeNav === 'subjects' && (
            <SubjectsView
              user={user}
              triggerCreate={createTrigger}
              onNotify={notify}
            />
          )}
          {activeNav === 'reports' && (
            <ReportsView user={user} onNotify={notify} />
          )}
          {activeNav === 'users' && user.role === 'admin' && (
            <UsersView
              user={user}
              triggerCreate={createTrigger}
              onNotify={notify}
            />
          )}
          {(activeNav === 'profile' || activeNav === 'settings') && (
            <ProfileSettingsView
              mode={activeNav}
              user={user}
              darkMode={darkMode}
              onToggleTheme={() => setDarkMode((v) => !v)}
              onUserUpdated={setUser}
              onResetAll={handleLogout}
              onNotify={notify}
            />
          )}
        </main>
      </div>
    </div>
  );
}
