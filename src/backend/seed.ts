import fs from 'node:fs';
import path from 'node:path';
import { db, setSetting } from './db.js';
import { hashPassword } from './auth.js';

fs.mkdirSync(path.join(process.cwd(), 'data'), { recursive: true });
db.exec(`DELETE FROM payments; DELETE FROM invoices; DELETE FROM scores; DELETE FROM assessments; DELETE FROM attendance;
DELETE FROM enrollments; DELETE FROM classes; DELETE FROM students; DELETE FROM users; DELETE FROM settings;`);
// reset AUTOINCREMENT counters so re-seeding keeps stable ids (teachers referenced by classes)
db.exec(`DELETE FROM sqlite_sequence WHERE name IN ('users','students','classes','enrollments','attendance','assessments','scores','invoices','payments')`);

const users = [
  ['Yasmin Adel', 'admin@fasl.demo', 'admin1234', 'admin'],
  ['Sherif Kamal', 'teacher@fasl.demo', 'teacher1234', 'teacher'],
  ['Laila Hassan', 'teacher2@fasl.demo', 'teacher1234', 'teacher'],
  ['Nour Adel', 'accounts@fasl.demo', 'accounts1234', 'accountant'],
] as const;
const addUser = db.prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)');
for (const [name, email, pw, role] of users) addUser.run(name, email, hashPassword(pw), role);

const first = ['Omar', 'Mona', 'Youssef', 'Salma', 'Karim', 'Nada', 'Hassan', 'Dina', 'Ali', 'Rana', 'Tarek', 'Heba', 'Amr', 'Sara', 'Khaled', 'Yara', 'Ziad', 'Malak', 'Fady', 'Jana', 'Mahmoud', 'Nour', 'Ibrahim', 'Farida'];
const firstAr = ['عمر', 'منى', 'يوسف', 'سلمى', 'كريم', 'ندى', 'حسن', 'دينا', 'علي', 'رنا', 'طارق', 'هبة', 'عمرو', 'سارة', 'خالد', 'يارا', 'زياد', 'ملك', 'فادي', 'جنى', 'محمود', 'نور', 'إبراهيم', 'فريدة'];
const last = ['Hassan', 'Sabry', 'Fathy', 'Adel', 'Kamal', 'Roshdy', 'Selim', 'Fouad', 'Nabil', 'Helmy', 'Farouk', 'Zaki'];
const lastAr = ['حسن', 'صبري', 'فتحي', 'عادل', 'كمال', 'رشدي', 'سليم', 'فؤاد', 'نبيل', 'حلمي', 'فاروق', 'زكي'];
const levels = ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4'];

const addStudent = db.prepare('INSERT INTO students (code,name,name_ar,level,guardian,phone,email,enrolled_at) VALUES (?,?,?,?,?,?,?,?)');
first.forEach((fn, i) => {
  const ln = last[i % last.length];
  const lnAr = lastAr[i % lastAr.length];
  const when = new Date();
  when.setDate(when.getDate() - (200 - i * 3));
  addStudent.run(`S-${1001 + i}`, `${fn} ${ln}`, `${firstAr[i]} ${lnAr}`, levels[i % levels.length],
    `${last[(i + 3) % last.length]} ${ln}`, `+20 100 ${String(1000000 + i * 7919).slice(0, 7)}`, `student${i + 1}@fasl.example`, when.toISOString().slice(0, 10));
});

const classes: [string, string, string, number, string, string, number, number, string][] = [
  ['Algebra II', 'جبر ٢', 'Mathematics', 2, 'Room 12', 'Grade 3', 18, 0, '09:00'],
  ['Arabic literature', 'أدب عربي', 'Arabic', 3, 'Room 4', 'Grade 3', 16, 0, '11:00'],
  ['Physics lab', 'مختبر فيزياء', 'Science', 2, 'Lab 1', 'Grade 4', 14, 1, '10:00'],
  ['English conversation', 'محادثة إنجليزية', 'English', 3, 'Room 7', 'Grade 2', 20, 1, '13:00'],
  ['Chemistry', 'كيمياء', 'Science', 2, 'Lab 2', 'Grade 4', 14, 2, '09:30'],
  ['History of Egypt', 'تاريخ مصر', 'History', 3, 'Room 9', 'Grade 1', 22, 3, '12:00'],
];
const addClass = db.prepare(`INSERT INTO classes (name,name_ar,subject,teacher_id,room,level,capacity,day_of_week,start_time,duration_minutes)
  VALUES (?,?,?,?,?,?,?,?,?,60)`);
classes.forEach(([name, nameAr, subject, teacher, room, level, cap, day, start]) =>
  addClass.run(name, nameAr, subject, teacher, room, level, cap, day, start));

const enroll = db.prepare('INSERT OR IGNORE INTO enrollments (class_id, student_id) VALUES (?,?)');
for (let c = 1; c <= classes.length; c++) {
  for (let s = 1; s <= 24; s++) {
    if ((s + c) % 3 !== 0) enroll.run(c, s);
  }
}

const addAttendance = db.prepare(`INSERT INTO attendance (class_id, student_id, date, status) VALUES (?,?,?,?)
  ON CONFLICT(class_id, student_id, date) DO NOTHING`);
const roster = (c: number) => db.prepare('SELECT student_id FROM enrollments WHERE class_id=?').all(c) as { student_id: number }[];
const rand = (n: number) => Math.floor(Math.random() * n);
for (let d = 12; d >= 0; d--) {
  const day = new Date();
  day.setDate(day.getDate() - d);
  const dow = day.getDay();
  const iso = day.toISOString().slice(0, 10);
  for (let c = 1; c <= classes.length; c++) {
    if (classes[c - 1][7] !== dow) continue;
    for (const row of roster(c)) {
      const roll = rand(20);
      const status = roll === 0 ? 'absent' : roll === 1 ? 'late' : roll === 2 ? 'excused' : 'present';
      addAttendance.run(c, row.student_id, iso, status);
    }
  }
}

const addAssessment = db.prepare('INSERT INTO assessments (class_id,title,title_ar,max_score,date) VALUES (?,?,?,?,?)');
const addScore = db.prepare('INSERT INTO scores (assessment_id,student_id,score) VALUES (?,?,?)');
const titles: [string, string][] = [['Unit 3 quiz', 'اختبار الوحدة ٣'], ['Midterm', 'نصف العام'], ['Oral test', 'اختبار شفهي']];
for (let c = 1; c <= 4; c++) {
  const when = new Date();
  when.setDate(when.getDate() - (10 + c));
  const info = addAssessment.run(c, titles[(c - 1) % 3][0], titles[(c - 1) % 3][1], 100, when.toISOString().slice(0, 10));
  for (const row of roster(c)) addScore.run(info.lastInsertRowid, row.student_id, 55 + rand(45));
}

setSetting('school_name', 'Fasl Academy');
setSetting('school_name_ar', 'أكاديمية فصل');
setSetting('address', '22 El Nasr St, Alexandria');
setSetting('phone', '+20 3 555 0123');
setSetting('term', 'Autumn 2026');
setSetting('currency', 'EGP');
setSetting('receipt_footer', 'Fees are refundable within 14 days of the term start.');

const addInvoice = db.prepare('INSERT INTO invoices (student_id,title,amount,due_date,status,created_at) VALUES (?,?,?,?,?,?)');
const addPayment = db.prepare('INSERT INTO payments (invoice_id,amount,method,created_at) VALUES (?,?,?,?)');
const feeTitles: [string, number][] = [['Term tuition', 4500], ['Transport', 900], ['Books and materials', 650], ['Activity fund', 350]];
for (let s = 1; s <= 24; s++) {
  const title = feeTitles[s % feeTitles.length];
  const when = new Date();
  when.setDate(when.getDate() - (40 - s));
  const due = new Date();
  due.setDate(due.getDate() + (s % 3 === 0 ? 14 : -5));
  const info = addInvoice.run(s, title[0], title[1], due.toISOString().slice(0, 10), 'unpaid', when.toISOString());
  const invoiceId = Number(info.lastInsertRowid);
  const roll = rand(10);
  if (roll < 6) {
    const payDate = new Date();
    payDate.setDate(payDate.getDate() - rand(20));
    addPayment.run(invoiceId, title[1], ['cash', 'card', 'transfer'][rand(3)], payDate.toISOString());
    db.prepare("UPDATE invoices SET status='paid' WHERE id=?").run(invoiceId);
  } else if (roll < 8) {
    const payDate = new Date();
    payDate.setDate(payDate.getDate() - rand(10));
    addPayment.run(invoiceId, Math.round(title[1] / 2), ['cash', 'transfer'][rand(2)], payDate.toISOString());
    db.prepare("UPDATE invoices SET status='partial' WHERE id=?").run(invoiceId);
  }
}

console.log('Seeded', {
  users: (db.prepare('SELECT COUNT(*) c FROM users').get() as { c: number }).c,
  students: (db.prepare('SELECT COUNT(*) c FROM students').get() as { c: number }).c,
  classes: (db.prepare('SELECT COUNT(*) c FROM classes').get() as { c: number }).c,
  attendance: (db.prepare('SELECT COUNT(*) c FROM attendance').get() as { c: number }).c,
  invoices: (db.prepare('SELECT COUNT(*) c FROM invoices').get() as { c: number }).c,
});
