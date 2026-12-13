export const ENGINEERING_DEPARTMENTS: string[] = [
  'Computer Science & Engineering (CSE)',
  'Information Technology (IT)',
  'Artificial Intelligence & Data Science (AI & DS)',
  'Electronics & Communication Engineering (ECE)',
  'Electrical & Electronics Engineering (EEE)',
  'Mechanical Engineering (MECH)',
  'Civil Engineering (CIVIL)',
  'Chemical Engineering (CHEM)',
  'Aerospace Engineering (AERO)',
  'Automobile Engineering (AUTO)',
  'Biotechnology Engineering (BIOTECH)',
  'Robotics & Automation Engineering',
  'Computer Science',
  'Electrical Engineering',
  'Business Administration',
];

export const DEGREE_CLASS_OPTIONS: string[] = [
  // B.E. Engineering Classes
  'B.E. Computer Science & Engineering',
  'B.E. Electronics & Communication Engineering',
  'B.E. Electrical & Electronics Engineering',
  'B.E. Mechanical Engineering',
  'B.E. Civil Engineering',
  'B.E. Aerospace Engineering',
  'B.E. Automobile Engineering',
  'B.E. Robotics & Automation Engineering',
  // B.Tech Engineering Classes
  'B.Tech. Computer Science & Engineering',
  'B.Tech. Information Technology',
  'B.Tech. Artificial Intelligence & Data Science',
  'B.Tech. Electronics & Communication Engineering',
  'B.Tech. Electrical & Electronics Engineering',
  'B.Tech. Mechanical Engineering',
  'B.Tech. Civil Engineering',
  'B.Tech. Chemical Engineering',
  'B.Tech. Biotechnology',
  // Postgraduate & Other Degrees
  'M.E. Computer Science & Engineering',
  'M.Tech. Computer Science & Engineering',
  'M.Tech. Artificial Intelligence & Data Science',
  'B.Sc. Computer Science',
  'BBA Finance & Strategy',
];

export const SECTION_OPTIONS: string[] = ['A', 'B', 'C', 'D'];

export function getSuggestedCourseForDepartment(department: string): string {
  const lower = department.toLowerCase();
  if (lower.includes('information technology')) return 'B.Tech. Information Technology';
  if (lower.includes('artificial intelligence'))
    return 'B.Tech. Artificial Intelligence & Data Science';
  if (lower.includes('computer science & engineering'))
    return 'B.E. Computer Science & Engineering';
  if (lower.includes('electronics & communication'))
    return 'B.E. Electronics & Communication Engineering';
  if (lower.includes('electrical')) return 'B.E. Electrical & Electronics Engineering';
  if (lower.includes('mechanical')) return 'B.E. Mechanical Engineering';
  if (lower.includes('civil')) return 'B.E. Civil Engineering';
  if (lower.includes('chemical')) return 'B.Tech. Chemical Engineering';
  if (lower.includes('aerospace')) return 'B.E. Aerospace Engineering';
  if (lower.includes('automobile')) return 'B.E. Automobile Engineering';
  if (lower.includes('biotechnology')) return 'B.Tech. Biotechnology';
  if (lower.includes('robotics')) return 'B.E. Robotics & Automation Engineering';
  if (lower.includes('business')) return 'BBA Finance & Strategy';
  return 'B.Tech. Computer Science & Engineering';
}

export function mergeDepartmentOptions(existing: string[]): string[] {
  const seen = new Set<string>();
  const combined: string[] = [];
  for (const item of [...existing, ...ENGINEERING_DEPARTMENTS]) {
    const trimmed = item.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      combined.push(trimmed);
    }
  }
  return combined;
}

export function mergeCourseOptions(currentCourse?: string): string[] {
  const seen = new Set<string>(DEGREE_CLASS_OPTIONS);
  if (currentCourse && currentCourse.trim() && !seen.has(currentCourse.trim())) {
    return [currentCourse.trim(), ...DEGREE_CLASS_OPTIONS];
  }
  return DEGREE_CLASS_OPTIONS;
}
