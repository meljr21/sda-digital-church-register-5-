export enum Role {
  CLERK = 'CLERK',
  TEACHER = 'TEACHER'
}

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: Role;
  assignedClass?: string;
  language?: string;
  churchName?: string;
}

export interface Student {
  id: string;
  name: string;
  classId: string;
  attendanceStatus: 'present' | 'absent' | 'sick' | 'travelled' | 'other' | 'unmarked';
  lessonStudied?: boolean;
  attendanceNote?: string;
  email?: string;
  phone?: string;
  age?: number;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  baptized?: boolean;
  member_since?: string;
  emergency_contact?: string;
  medical_notes?: string;
  address?: string;
}

export interface Visitor {
  id: string;
  name: string;
  classId: string;
  contact?: string;
  location?: string;
  purpose?: string;
}

export interface Class {
  id: string;
  name: string;
  teacherId: string;
  students: Student[];
  language?: string;
}

export interface Announcement {
  id: string;
  teacherId: string;
  teacherName: string;
  className: string;
  content: string;
  timestamp: string;
  status: 'pending' | 'compiled';
}

export interface AttendanceRecord {
  id: string;
  date: string;
  classId: string;
  className: string;
  teacherId: string;
  teacherName: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  visitorCount: number;
  lessonStudyCount?: number;
  records: Student[];
  visitors: Visitor[];
}

export interface Offerings {
  weeklyMission: number;
  thirteenthSabbath: number;
  birthdayThank: number;
  investmentFund: number;
}
