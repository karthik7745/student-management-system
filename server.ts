import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { db, initializeDatabase, logActivity } from './server/db.ts';
import { cleanInt, cleanString, requireAuth, requireRole } from './server/security.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { studentRouter } from './server/routes/studentRoutes.ts';
import { teacherRouter } from './server/routes/teacherRoutes.ts';
import { subjectRouter } from './server/routes/subjectRoutes.ts';
import { attendanceRouter } from './server/routes/attendanceRoutes.ts';
import { marksRouter } from './server/routes/marksRoutes.ts';
import { reportRouter } from './server/routes/reportRoutes.ts';
import { userRouter } from './server/routes/userRoutes.ts';

initializeDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

// Security headers (allow AI Studio iframe embedding without X-Frame-Options)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      }
    } catch {
      // Ignore malformed origin header
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// REST API routes
app.use('/api/auth', authRouter);
app.use('/api/students', studentRouter);
app.use('/api/teachers', teacherRouter);
app.use('/api/subjects', subjectRouter);
app.use('/api/attendance', attendanceRouter);
app.use('/api/marks', marksRouter);
app.use('/api/reports', reportRouter);
app.use('/api/users', userRouter);

// Institution settings endpoints
app.get('/api/settings', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM institution_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const settings: Record<string, string> = {};
  for (const r of rows) {
    settings[r.key] = r.value;
  }
  res.json({ settings });
});

app.put('/api/settings', requireAuth, requireRole('admin'), (req, res) => {
  const institutionName = cleanString(req.body?.institution_name, 120);
  const academicTerm = cleanString(req.body?.academic_term, 60);
  const passingPct = cleanInt(req.body?.passing_percentage, 1, 95);
  const attendanceThreshold = cleanInt(req.body?.attendance_threshold, 10, 100);

  if (!institutionName || !academicTerm || passingPct === null || attendanceThreshold === null) {
    res.status(400).json({ error: 'All institution settings values must be valid.' });
    return;
  }

  const upsert = db.prepare(
    `INSERT INTO institution_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  );
  upsert.run('institution_name', institutionName);
  upsert.run('academic_term', academicTerm);
  upsert.run('passing_percentage', String(passingPct));
  upsert.run('attendance_threshold', String(attendanceThreshold));

  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'SETTINGS',
    'settings',
    'Updated institution academic policy settings'
  );

  res.json({
    settings: {
      institution_name: institutionName,
      academic_term: academicTerm,
      passing_percentage: String(passingPct),
      attendance_threshold: String(attendanceThreshold),
    },
  });
});

// Unknown API handler (prevents falling through to HTML)
app.all('/api/*splat', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Error boundary
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  }
);

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*splat', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Student Management System running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
