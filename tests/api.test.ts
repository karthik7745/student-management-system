import assert from 'node:assert/strict';
import express from 'express';
import { AddressInfo } from 'node:net';
import test from 'node:test';
import { db, initializeDatabase } from '../server/db.ts';
import { authRouter } from '../server/routes/authRoutes.ts';
import { studentRouter } from '../server/routes/studentRoutes.ts';
import { teacherRouter } from '../server/routes/teacherRoutes.ts';
import { subjectRouter } from '../server/routes/subjectRoutes.ts';
import { attendanceRouter } from '../server/routes/attendanceRoutes.ts';
import { marksRouter } from '../server/routes/marksRoutes.ts';
import { reportRouter } from '../server/routes/reportRoutes.ts';
import { userRouter } from '../server/routes/userRoutes.ts';

initializeDatabase();

const app = express();
app.use(express.json());
app.use('/api/auth', authRouter);
app.use('/api/students', studentRouter);
app.use('/api/teachers', teacherRouter);
app.use('/api/subjects', subjectRouter);
app.use('/api/attendance', attendanceRouter);
app.use('/api/marks', marksRouter);
app.use('/api/reports', reportRouter);
app.use('/api/users', userRouter);

let baseUrl = '';
let server: ReturnType<typeof app.listen>;

test.before(async () => {
  // Reset tables for isolated test run
  db.exec(`
    DELETE FROM marks;
    DELETE FROM attendance;
    DELETE FROM subjects;
    DELETE FROM students;
    DELETE FROM teachers;
    DELETE FROM activities;
    DELETE FROM users;
  `);

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function api(path: string, opts: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((opts.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...opts, headers });
  const body = await res.json();
  return { status: res.status, body };
}

test('End-to-end RBAC, CRUD, duplicate prevention, and marks/attendance validation', async () => {
  // 1. Bootstrap status & admin claim
  const statusRes = await api('/api/auth/bootstrap-status');
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.body.adminExists, false);

  const adminSetup = await api('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Test Admin',
      email: 'admin@test.edu',
      password: 'Password123!',
      seedSampleData: false,
    }),
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.body.token as string;
  assert.ok(adminToken);

  // 2. Second bootstrap attempt must fail with 409
  const secondSetup = await api('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Rogue Admin',
      email: 'rogue@test.edu',
      password: 'Password123!',
    }),
  });
  assert.equal(secondSetup.status, 409);

  // 3. Public registration cannot create admin or teacher
  const badReg = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      role: 'admin',
      name: 'Fake Admin',
      email: 'fake@test.edu',
      password: 'Password123!',
    }),
  });
  assert.equal(badReg.status, 403);

  // 4. Student CRUD & duplicate prevention
  const createStu = await api(
    '/api/students',
    {
      method: 'POST',
      body: JSON.stringify({
        student_id: 'STU-100',
        full_name: 'Alice Mercer',
        email: 'alice@test.edu',
        phone: '+1 555-000-0100',
        department: 'Computer Science',
        course: 'B.Sc. CS',
        year: 2,
        section: 'A',
        dob: '2006-03-10',
      }),
    },
    adminToken
  );
  assert.equal(createStu.status, 201);
  const aliceId = createStu.body.student.id as number;

  const dupStu = await api(
    '/api/students',
    {
      method: 'POST',
      body: JSON.stringify({
        student_id: 'STU-100',
        full_name: 'Alice Duplicate',
        email: 'alice2@test.edu',
        phone: '+1 555-000-0101',
        department: 'Computer Science',
        course: 'B.Sc. CS',
        year: 2,
        section: 'A',
        dob: '2006-03-10',
      }),
    },
    adminToken
  );
  assert.equal(dupStu.status, 409);

  // 5. Teacher & Subject creation
  const createTeacher = await api(
    '/api/teachers',
    {
      method: 'POST',
      body: JSON.stringify({
        teacher_code: 'FAC-10',
        full_name: 'Dr. Bob Stone',
        email: 'bob@test.edu',
        phone: '+1 555-111-0010',
        department: 'Computer Science',
        designation: 'Professor',
        specialization: 'Systems',
      }),
    },
    adminToken
  );
  assert.equal(createTeacher.status, 201);
  const teacherId = createTeacher.body.teacher.id as number;

  const teacherUserRes = await api(
    '/api/users',
    {
      method: 'POST',
      body: JSON.stringify({
        name: 'Dr. Bob Stone',
        email: 'bob@test.edu',
        role: 'teacher',
        password: 'TeacherPass123!',
        linked_teacher_id: teacherId,
      }),
    },
    adminToken
  );
  assert.equal(teacherUserRes.status, 201);

  const teacherLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'bob@test.edu', password: 'TeacherPass123!' }),
  });
  assert.equal(teacherLogin.status, 200);
  const teacherToken = teacherLogin.body.token as string;

  const createSub = await api(
    '/api/subjects',
    {
      method: 'POST',
      body: JSON.stringify({
        code: 'CS-201',
        name: 'Algorithms',
        department: 'Computer Science',
        year: 2,
        credits: 4,
        max_internal: 40,
        max_semester: 60,
        teacher_id: teacherId,
      }),
    },
    adminToken
  );
  assert.equal(createSub.status, 201);
  const subId = createSub.body.subject.id as number;

  // 6. Teacher records attendance & duplicate attendance prevention
  const att1 = await api(
    '/api/attendance',
    {
      method: 'POST',
      body: JSON.stringify({
        student_id: aliceId,
        date: '2026-12-10',
        status: 'Present',
      }),
    },
    teacherToken
  );
  assert.equal(att1.status, 201);

  const attDup = await api(
    '/api/attendance',
    {
      method: 'POST',
      body: JSON.stringify({
        student_id: aliceId,
        date: '2026-12-10',
        status: 'Absent',
      }),
    },
    teacherToken
  );
  assert.equal(attDup.status, 409);

  // 7. Marks validation against max marks + grade calculation
  const badMarks = await api(
    '/api/marks',
    {
      method: 'POST',
      body: JSON.stringify({
        student_id: aliceId,
        subject_id: subId,
        exam_term: 'Fall 2026',
        internal_marks: 45, // exceeds 40!
        semester_marks: 50,
      }),
    },
    teacherToken
  );
  assert.equal(badMarks.status, 400);

  const goodMarks = await api(
    '/api/marks',
    {
      method: 'POST',
      body: JSON.stringify({
        student_id: aliceId,
        subject_id: subId,
        exam_term: 'Fall 2026',
        internal_marks: 36,
        semester_marks: 54,
      }),
    },
    teacherToken
  );
  assert.equal(goodMarks.status, 201);
  assert.equal(goodMarks.body.mark.total_marks, 90);
  assert.equal(goodMarks.body.mark.grade, 'A+');
  assert.equal(goodMarks.body.mark.result, 'Pass');

  // 8. Student registration linking & strict RBAC check
  const stuReg = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      role: 'student',
      name: 'Alice Mercer',
      email: 'alice@test.edu',
      password: 'StudentPass123!',
      student_id: 'STU-100',
      phone: '+1 555-000-0100',
      department: 'Computer Science',
      course: 'B.Sc. CS',
      year: 2,
      section: 'A',
      dob: '2006-03-10',
    }),
  });
  assert.equal(stuReg.status, 201);
  const studentToken = stuReg.body.token as string;

  // Student cannot access admin/teacher lists
  const forbiddenStudents = await api('/api/students', {}, studentToken);
  assert.equal(forbiddenStudents.status, 403);

  const forbiddenUsers = await api('/api/users', {}, studentToken);
  assert.equal(forbiddenUsers.status, 403);

  // Student can view own profile and dashboard
  const myProfile = await api('/api/students/my-profile', {}, studentToken);
  assert.equal(myProfile.status, 200);
  assert.equal(myProfile.body.student.student_id, 'STU-100');
  assert.equal(myProfile.body.marks.length, 1);
  assert.equal(myProfile.body.attendanceSummary.percentage, 100);
});
