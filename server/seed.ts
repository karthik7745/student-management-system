import { db, logActivity } from './db.ts';
import { computeGradeAndResult, hashPassword } from './security.ts';

export function seedCampusDataset(
  adminUserId: number,
  adminName: string,
  optionalDemoPassword?: string
): {
  teachersCreated: number;
  studentsCreated: number;
  subjectsCreated: number;
  attendanceCreated: number;
  marksCreated: number;
  accountsCreated: number;
} {
  const teachersData = [
    {
      teacher_code: 'FAC-101',
      full_name: 'Dr. Eleanor Vance',
      email: 'e.vance@alderbrook.edu',
      phone: '+1 555-204-1101',
      department: 'Computer Science & Engineering (CSE)',
      designation: 'Associate Professor',
      specialization: 'Distributed Systems & Databases',
    },
    {
      teacher_code: 'FAC-102',
      full_name: 'Prof. Marcus Sterling',
      email: 'm.sterling@alderbrook.edu',
      phone: '+1 555-204-1102',
      department: 'Information Technology (IT)',
      designation: 'Assistant Professor',
      specialization: 'Algorithms & Cloud Computing',
    },
    {
      teacher_code: 'FAC-201',
      full_name: 'Dr. Priya Nair',
      email: 'p.nair@alderbrook.edu',
      phone: '+1 555-204-2101',
      department: 'Electronics & Communication Engineering (ECE)',
      designation: 'Professor',
      specialization: 'Embedded & VLSI Systems',
    },
    {
      teacher_code: 'FAC-301',
      full_name: 'Prof. Julian Thorne',
      email: 'j.thorne@alderbrook.edu',
      phone: '+1 555-204-3101',
      department: 'Mechanical Engineering (MECH)',
      designation: 'Senior Lecturer',
      specialization: 'Thermodynamics & CAD/CAM',
    },
  ];

  const studentsData = [
    {
      student_id: 'STU-2026-001',
      full_name: 'Maya Lin',
      email: 'maya.lin@alderbrook.edu',
      phone: '+1 555-310-0001',
      department: 'Computer Science & Engineering (CSE)',
      course: 'B.E. Computer Science & Engineering',
      year: 2,
      section: 'A',
      dob: '2006-04-12',
    },
    {
      student_id: 'STU-2026-002',
      full_name: 'Liam OConnor',
      email: 'liam.oconnor@alderbrook.edu',
      phone: '+1 555-310-0002',
      department: 'Computer Science & Engineering (CSE)',
      course: 'B.Tech. Computer Science & Engineering',
      year: 2,
      section: 'A',
      dob: '2006-08-23',
    },
    {
      student_id: 'STU-2026-003',
      full_name: 'Sofia Alvarez',
      email: 'sofia.alvarez@alderbrook.edu',
      phone: '+1 555-310-0003',
      department: 'Information Technology (IT)',
      course: 'B.Tech. Information Technology',
      year: 2,
      section: 'B',
      dob: '2006-01-19',
    },
    {
      student_id: 'STU-2026-004',
      full_name: 'Aarav Patel',
      email: 'aarav.patel@alderbrook.edu',
      phone: '+1 555-310-0004',
      department: 'Computer Science & Engineering (CSE)',
      course: 'B.E. Computer Science & Engineering',
      year: 3,
      section: 'A',
      dob: '2005-11-05',
    },
    {
      student_id: 'STU-2026-005',
      full_name: 'Chloe Bennett',
      email: 'chloe.bennett@alderbrook.edu',
      phone: '+1 555-310-0005',
      department: 'Artificial Intelligence & Data Science (AI & DS)',
      course: 'B.Tech. Artificial Intelligence & Data Science',
      year: 3,
      section: 'A',
      dob: '2005-07-14',
    },
    {
      student_id: 'STU-2026-006',
      full_name: 'Noah Kim',
      email: 'noah.kim@alderbrook.edu',
      phone: '+1 555-310-0006',
      department: 'Electronics & Communication Engineering (ECE)',
      course: 'B.E. Electronics & Communication Engineering',
      year: 2,
      section: 'A',
      dob: '2006-02-28',
    },
    {
      student_id: 'STU-2026-007',
      full_name: 'Hannah Brooks',
      email: 'hannah.brooks@alderbrook.edu',
      phone: '+1 555-310-0007',
      department: 'Electronics & Communication Engineering (ECE)',
      course: 'B.Tech. Electronics & Communication Engineering',
      year: 2,
      section: 'A',
      dob: '2006-09-03',
    },
    {
      student_id: 'STU-2026-008',
      full_name: 'Daniel Mensah',
      email: 'daniel.mensah@alderbrook.edu',
      phone: '+1 555-310-0008',
      department: 'Electrical & Electronics Engineering (EEE)',
      course: 'B.E. Electrical & Electronics Engineering',
      year: 3,
      section: 'B',
      dob: '2005-05-17',
    },
    {
      student_id: 'STU-2026-009',
      full_name: 'Isabella Rossi',
      email: 'isabella.rossi@alderbrook.edu',
      phone: '+1 555-310-0009',
      department: 'Mechanical Engineering (MECH)',
      course: 'B.E. Mechanical Engineering',
      year: 2,
      section: 'A',
      dob: '2006-06-21',
    },
    {
      student_id: 'STU-2026-010',
      full_name: 'Ethan Brooks',
      email: 'ethan.brooks@alderbrook.edu',
      phone: '+1 555-310-0010',
      department: 'Civil Engineering (CIVIL)',
      course: 'B.Tech. Civil Engineering',
      year: 2,
      section: 'A',
      dob: '2006-12-09',
    },
  ];

  let teachersCreated = 0;
  let studentsCreated = 0;
  let subjectsCreated = 0;
  let attendanceCreated = 0;
  let marksCreated = 0;
  let accountsCreated = 0;

  const insertTeacher = db.prepare(
    `INSERT OR IGNORE INTO teachers (teacher_code, full_name, email, phone, department, designation, specialization)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const t of teachersData) {
    const info = insertTeacher.run(
      t.teacher_code,
      t.full_name,
      t.email,
      t.phone,
      t.department,
      t.designation,
      t.specialization
    );
    if (Number(info.changes) > 0) teachersCreated++;
  }

  const insertStudent = db.prepare(
    `INSERT OR IGNORE INTO students (student_id, full_name, email, phone, department, course, year, section, dob)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of studentsData) {
    const info = insertStudent.run(
      s.student_id,
      s.full_name,
      s.email,
      s.phone,
      s.department,
      s.course,
      s.year,
      s.section,
      s.dob
    );
    if (Number(info.changes) > 0) studentsCreated++;
  }

  const teacherMap = new Map<string, number>();
  for (const row of db.prepare('SELECT id, teacher_code FROM teachers').all() as Array<{
    id: number;
    teacher_code: string;
  }>) {
    teacherMap.set(row.teacher_code, row.id);
  }

  const subjectsData = [
    {
      code: 'CS-201',
      name: 'Data Structures & Algorithms',
      department: 'Computer Science & Engineering (CSE)',
      year: 2,
      credits: 4,
      max_internal: 40,
      max_semester: 60,
      teacher_code: 'FAC-101',
    },
    {
      code: 'CS-204',
      name: 'Database Management Systems',
      department: 'Computer Science & Engineering (CSE)',
      year: 2,
      credits: 4,
      max_internal: 40,
      max_semester: 60,
      teacher_code: 'FAC-101',
    },
    {
      code: 'IT-202',
      name: 'Web Engineering & Cloud Architecture',
      department: 'Information Technology (IT)',
      year: 2,
      credits: 4,
      max_internal: 40,
      max_semester: 60,
      teacher_code: 'FAC-102',
    },
    {
      code: 'CS-302',
      name: 'Operating Systems Architecture',
      department: 'Computer Science & Engineering (CSE)',
      year: 3,
      credits: 4,
      max_internal: 40,
      max_semester: 60,
      teacher_code: 'FAC-101',
    },
    {
      code: 'EC-202',
      name: 'Digital Signal Processing',
      department: 'Electronics & Communication Engineering (ECE)',
      year: 2,
      credits: 4,
      max_internal: 30,
      max_semester: 70,
      teacher_code: 'FAC-201',
    },
    {
      code: 'ME-205',
      name: 'Engineering Thermodynamics',
      department: 'Mechanical Engineering (MECH)',
      year: 2,
      credits: 3,
      max_internal: 40,
      max_semester: 60,
      teacher_code: 'FAC-301',
    },
  ];

  const insertSubject = db.prepare(
    `INSERT OR IGNORE INTO subjects (code, name, department, year, credits, max_internal, max_semester, teacher_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const sub of subjectsData) {
    const info = insertSubject.run(
      sub.code,
      sub.name,
      sub.department,
      sub.year,
      sub.credits,
      sub.max_internal,
      sub.max_semester,
      teacherMap.get(sub.teacher_code) ?? null
    );
    if (Number(info.changes) > 0) subjectsCreated++;
  }

  // Optionally provision sample teacher & student login accounts using admin-supplied password
  if (optionalDemoPassword && optionalDemoPassword.length >= 8) {
    const pwdHash = hashPassword(optionalDemoPassword);
    const firstTeacher = db
      .prepare('SELECT id, full_name, email FROM teachers ORDER BY id ASC LIMIT 1')
      .get() as { id: number; full_name: string; email: string } | undefined;
    if (firstTeacher) {
      const res = db
        .prepare(
          `INSERT OR IGNORE INTO users (name, email, password_hash, role, active, linked_teacher_id)
           VALUES (?, ?, ?, 'teacher', 1, ?)`
        )
        .run(firstTeacher.full_name, firstTeacher.email, pwdHash, firstTeacher.id);
      if (Number(res.changes) > 0) accountsCreated++;
    }

    const firstStudent = db
      .prepare('SELECT id, full_name, email FROM students ORDER BY id ASC LIMIT 1')
      .get() as { id: number; full_name: string; email: string } | undefined;
    if (firstStudent) {
      const res = db
        .prepare(
          `INSERT OR IGNORE INTO users (name, email, password_hash, role, active, linked_student_id)
           VALUES (?, ?, ?, 'student', 1, ?)`
        )
        .run(firstStudent.full_name, firstStudent.email, pwdHash, firstStudent.id);
      if (Number(res.changes) > 0) accountsCreated++;
    }
  }

  // Seed 6 days of attendance up to today
  const allStudents = db
    .prepare('SELECT id, department, year FROM students ORDER BY id ASC')
    .all() as Array<{ id: number; department: string; year: number }>;

  const allSubjects = db
    .prepare('SELECT id, department, year, max_internal, max_semester FROM subjects')
    .all() as Array<{
    id: number;
    department: string;
    year: number;
    max_internal: number;
    max_semester: number;
  }>;

  const insertAttendance = db.prepare(
    `INSERT OR IGNORE INTO attendance (student_id, date, status, marked_by, remarks)
     VALUES (?, ?, ?, ?, ?)`
  );

  const today = new Date();
  const statusPattern: Array<'Present' | 'Absent' | 'Late'> = [
    'Present',
    'Present',
    'Present',
    'Present',
    'Late',
    'Present',
    'Absent',
    'Present',
  ];

  for (let dayOffset = 5; dayOffset >= 0; dayOffset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - dayOffset);
    const dateStr = d.toISOString().slice(0, 10);

    allStudents.forEach((student, idx) => {
      const status = statusPattern[(idx + dayOffset) % statusPattern.length];
      const info = insertAttendance.run(
        student.id,
        dateStr,
        status,
        adminUserId,
        status === 'Late' ? 'Arrived 10 mins after roll call' : ''
      );
      if (Number(info.changes) > 0) attendanceCreated++;
    });
  }

  // Seed marks for matching department + year subjects
  const insertMarks = db.prepare(
    `INSERT OR IGNORE INTO marks (
      student_id, subject_id, exam_term, internal_marks, semester_marks,
      total_marks, max_marks, percentage, grade, result, entered_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  allStudents.forEach((student, sIdx) => {
    const matchingSubjects = allSubjects.filter(
      (sub) => sub.department === student.department && sub.year === student.year
    );
    matchingSubjects.forEach((sub, subIdx) => {
      const internalRatio = 0.68 + ((sIdx * 7 + subIdx * 11) % 28) / 100;
      const semRatio = 0.62 + ((sIdx * 13 + subIdx * 5) % 34) / 100;
      const internal = Math.min(
        sub.max_internal,
        Math.round(sub.max_internal * internalRatio)
      );
      const semester = Math.min(
        sub.max_semester,
        Math.round(sub.max_semester * semRatio)
      );
      const total = internal + semester;
      const maxMarks = sub.max_internal + sub.max_semester;
      const percentage = Math.round((total / maxMarks) * 10000) / 100;
      const { grade, result } = computeGradeAndResult(percentage, 40);

      const info = insertMarks.run(
        student.id,
        sub.id,
        'Fall 2026',
        internal,
        semester,
        total,
        maxMarks,
        percentage,
        grade,
        result,
        adminUserId
      );
      if (Number(info.changes) > 0) marksCreated++;
    });
  });

  logActivity(
    adminUserId,
    adminName,
    'admin',
    'SEED',
    'system',
    `Initialized campus dataset (${studentsCreated} students, ${teachersCreated} faculty, ${subjectsCreated} subjects)`
  );

  return {
    teachersCreated,
    studentsCreated,
    subjectsCreated,
    attendanceCreated,
    marksCreated,
    accountsCreated,
  };
}
