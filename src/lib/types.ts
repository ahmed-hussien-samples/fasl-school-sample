export interface Student {
  id: number; code: string; name: string; name_ar: string; level: string;
  guardian: string | null; phone: string | null; email: string | null; enrolled_at: string;
  classes?: number; due?: number;
}
export interface ClassRow {
  id: number; name: string; name_ar: string; subject: string; teacher_id: number | null; teacher?: string | null;
  room: string | null; level: string; capacity: number; day_of_week: number; start_time: string;
  duration_minutes: number; students?: number;
}
export interface AttendanceRow { id: number; code: string; name: string; name_ar: string; status: 'present' | 'absent' | 'late' | 'excused' | null; note: string | null }
export interface Assessment { id: number; class_id: number; title: string; title_ar: string | null; max_score: number; date: string }
export interface ScoreRow { id: number; code: string; name: string; name_ar: string; score: number | null }
export interface Invoice {
  id: number; student_id: number; student: string; name_ar: string; student_code: string; level: string;
  title: string; amount: number; due_date: string; status: 'unpaid' | 'partial' | 'paid' | 'waived'; paid: number;
}
export interface Teacher { id: number; name: string; email: string }
