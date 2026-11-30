import express from 'express';
import cors from 'cors';
import { z } from 'zod';
import { db, getSetting, setSetting } from './db.js';
import { authenticate, requireRole, findUserByEmail, verifyPassword, signToken } from './auth.js';

export const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const round2 = (n: number) => Math.round(n * 100) / 100;
const today = () => new Date().toISOString().slice(0, 10);

app.post('/api/auth/login', (req, res) => {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Email and password are required' });
  const user = findUserByEmail(parsed.data.email);
  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  const safe = { id: user.id, name: user.name, email: user.email, role: user.role };
  res.json({ token: signToken(safe), user: safe });
});

app.get('/api/auth/me', authenticate, (req, res) => res.json({ user: req.user }));

app.get('/api/dashboard', authenticate, (_req, res) => {
  const students = db.prepare('SELECT COUNT(*) AS c FROM students WHERE active=1').get() as { c: number };
  const classes = db.prepare('SELECT COUNT(*) AS c FROM classes').get() as { c: number };
  const attendanceToday = db.prepare('SELECT status, COUNT(*) AS c FROM attendance WHERE date=? GROUP BY status').all(today()) as { status: string; c: number }[];
  const totalMarks = attendanceToday.reduce((s, r) => s + r.c, 0);
  const present = attendanceToday.filter((r) => r.status === 'present' || r.status === 'late').reduce((s, r) => s + r.c, 0);
  const rate = totalMarks ? Math.round((present / totalMarks) * 100) : null;
  const outstanding = db.prepare(`SELECT COALESCE(SUM(i.amount - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.invoice_id=i.id),0)),0) AS due
    FROM invoices i WHERE i.status IN ('unpaid','partial')`).get() as { due: number };
  const collected = db.prepare('SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE date(created_at)=?').get(today()) as { total: number };
  const week = db.prepare(`SELECT date(created_at) AS day, SUM(amount) AS total FROM payments
    WHERE date(created_at) >= date('now','-13 days') GROUP BY 1 ORDER BY 1`).all();
  const attendanceSeries = db.prepare(`SELECT date, SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END) AS present, COUNT(*) AS total
    FROM attendance WHERE date >= date('now','-13 days') GROUP BY date ORDER BY date`).all();
  const todayClasses = db.prepare(`SELECT c.id, c.name, c.name_ar, c.subject, c.room, c.start_time, u.name AS teacher,
    (SELECT COUNT(*) FROM enrollments e WHERE e.class_id=c.id) AS students
    FROM classes c LEFT JOIN users u ON u.id=c.teacher_id
    WHERE c.day_of_week = CAST(strftime('%w', 'now') AS INTEGER) ORDER BY c.start_time`).all();
  const recentPayments = db.prepare(`SELECT p.id, p.amount, p.method, p.created_at, i.title, s.name AS student, s.name_ar
    FROM payments p JOIN invoices i ON i.id=p.invoice_id JOIN students s ON s.id=i.student_id
    ORDER BY p.id DESC LIMIT 6`).all();
  res.json({
    students: students.c, classes: classes.c,
    attendance: { rate, marks: totalMarks },
    fees: { outstanding: round2(outstanding.due), collectedToday: round2(collected.total) },
    collectionsByDay: week, attendanceSeries, todayClasses, recentPayments,
  });
});

app.get('/api/students', authenticate, (req, res) => {
  const q = String(req.query.q || '').trim();
  const level = String(req.query.level || '');
  res.json(db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM enrollments e WHERE e.student_id=s.id) AS classes,
    (SELECT COALESCE(SUM(i.amount - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.invoice_id=i.id),0)),0) FROM invoices i
      WHERE i.student_id=s.id AND i.status IN ('unpaid','partial')) AS due
    FROM students s WHERE s.active=1
      AND (? = '' OR s.name LIKE ? OR s.name_ar LIKE ? OR s.code LIKE ? OR IFNULL(s.guardian,'') LIKE ?)
      AND (? = '' OR s.level = ?)
    ORDER BY s.name`).all(q, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, level, level));
});

const studentSchema = z.object({
  code: z.string().min(1), name: z.string().min(1), name_ar: z.string().min(1),
  level: z.string().default('Grade 1'), guardian: z.string().optional().nullable(),
  phone: z.string().optional().nullable(), email: z.string().optional().nullable(),
});

app.post('/api/students', authenticate, requireRole('admin', 'accountant'), (req, res) => {
  const parsed = studentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check the student fields' });
  const d = parsed.data;
  if (db.prepare('SELECT id FROM students WHERE code=?').get(d.code)) return res.status(409).json({ error: 'That student code is already used' });
  const info = db.prepare('INSERT INTO students (code,name,name_ar,level,guardian,phone,email) VALUES (?,?,?,?,?,?,?)')
    .run(d.code, d.name, d.name_ar, d.level, d.guardian ?? null, d.phone ?? null, d.email ?? null);
  res.status(201).json(db.prepare('SELECT * FROM students WHERE id=?').get(info.lastInsertRowid));
});

app.patch('/api/students/:id', authenticate, requireRole('admin', 'accountant'), (req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare('SELECT * FROM students WHERE id=?').get(id) as Record<string, unknown> | undefined;
  if (!current) return res.status(404).json({ error: 'Student not found' });
  const parsed = studentSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check the student fields' });
  const d = { ...current, ...parsed.data } as Record<string, unknown>;
  db.prepare('UPDATE students SET code=?,name=?,name_ar=?,level=?,guardian=?,phone=?,email=? WHERE id=?')
    .run(d.code as string, d.name as string, d.name_ar as string, d.level as string, (d.guardian as string) ?? null, (d.phone as string) ?? null, (d.email as string) ?? null, id);
  res.json(db.prepare('SELECT * FROM students WHERE id=?').get(id));
});

app.delete('/api/students/:id', authenticate, requireRole('admin'), (req, res) => {
  const info = db.prepare('UPDATE students SET active=0 WHERE id=?').run(Number(req.params.id));
  if (!info.changes) return res.status(404).json({ error: 'Student not found' });
  res.json({ ok: true });
});

/* --------------------------------- classes ------------------------------- */

app.get('/api/classes', authenticate, (_req, res) => {
  res.json(db.prepare(`SELECT c.*, u.name AS teacher, (SELECT COUNT(*) FROM enrollments e WHERE e.class_id=c.id) AS students
    FROM classes c LEFT JOIN users u ON u.id=c.teacher_id ORDER BY c.day_of_week, c.start_time`).all());
});

const classSchema = z.object({
  name: z.string().min(1), name_ar: z.string().min(1), subject: z.string().min(1),
  teacher_id: z.number().int().positive().optional().nullable(), room: z.string().optional().nullable(),
  level: z.string().default('Grade 1'), capacity: z.number().int().positive().default(20),
  day_of_week: z.number().int().min(0).max(6).default(0), start_time: z.string().default('09:00'),
  duration_minutes: z.number().int().positive().default(60),
});

app.post('/api/classes', authenticate, requireRole('admin'), (req, res) => {
  const parsed = classSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check the class fields' });
  const d = parsed.data;
  const info = db.prepare(`INSERT INTO classes (name,name_ar,subject,teacher_id,room,level,capacity,day_of_week,start_time,duration_minutes)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(d.name, d.name_ar, d.subject, d.teacher_id ?? null, d.room ?? null, d.level, d.capacity, d.day_of_week, d.start_time, d.duration_minutes);
  res.status(201).json(db.prepare('SELECT * FROM classes WHERE id=?').get(info.lastInsertRowid));
});

app.patch('/api/classes/:id', authenticate, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare('SELECT * FROM classes WHERE id=?').get(id) as Record<string, unknown> | undefined;
  if (!current) return res.status(404).json({ error: 'Class not found' });
  const parsed = classSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check the class fields' });
  const d = { ...current, ...parsed.data } as Record<string, unknown>;
  db.prepare(`UPDATE classes SET name=?,name_ar=?,subject=?,teacher_id=?,room=?,level=?,capacity=?,day_of_week=?,start_time=?,duration_minutes=? WHERE id=?`)
    .run(d.name as string, d.name_ar as string, d.subject as string, (d.teacher_id as number) ?? null, (d.room as string) ?? null, d.level as string, d.capacity as number, d.day_of_week as number, d.start_time as string, d.duration_minutes as number, id);
  res.json(db.prepare('SELECT * FROM classes WHERE id=?').get(id));
});

app.delete('/api/classes/:id', authenticate, requireRole('admin'), (req, res) => {
  const info = db.prepare('DELETE FROM classes WHERE id=?').run(Number(req.params.id));
  if (!info.changes) return res.status(404).json({ error: 'Class not found' });
  res.json({ ok: true });
});

app.get('/api/classes/:id/roster', authenticate, (req, res) => {
  res.json(db.prepare(`SELECT s.id, s.code, s.name, s.name_ar, s.level FROM enrollments e JOIN students s ON s.id=e.student_id
    WHERE e.class_id=? AND s.active=1 ORDER BY s.name`).all(Number(req.params.id)));
});

app.post('/api/classes/:id/enroll', authenticate, requireRole('admin'), (req, res) => {
  const classId = Number(req.params.id);
  const parsed = z.object({ student_ids: z.array(z.number().int().positive()).min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Pick at least one student' });
  const cls = db.prepare('SELECT * FROM classes WHERE id=?').get(classId) as { capacity: number } | undefined;
  if (!cls) return res.status(404).json({ error: 'Class not found' });
  const enrolled = (db.prepare('SELECT COUNT(*) AS c FROM enrollments WHERE class_id=?').get(classId) as { c: number }).c;
  if (enrolled + parsed.data.student_ids.length > cls.capacity) return res.status(400).json({ error: 'That would go over the class capacity' });
  const insert = db.prepare('INSERT OR IGNORE INTO enrollments (class_id, student_id) VALUES (?,?)');
  const tx = db.transaction(() => { for (const sid of parsed.data.student_ids) insert.run(classId, sid); });
  tx();
  res.status(201).json({ ok: true, students: (db.prepare('SELECT COUNT(*) AS c FROM enrollments WHERE class_id=?').get(classId) as { c: number }).c });
});

app.delete('/api/classes/:id/enroll/:studentId', authenticate, requireRole('admin'), (req, res) => {
  db.prepare('DELETE FROM enrollments WHERE class_id=? AND student_id=?').run(Number(req.params.id), Number(req.params.studentId));
  res.json({ ok: true });
});

/* -------------------------------- attendance ----------------------------- */

app.get('/api/attendance', authenticate, (req, res) => {
  const classId = Number(req.query.class_id || 0);
  const date = String(req.query.date || today());
  if (!classId) return res.status(400).json({ error: 'Pick a class' });
  res.json({
    date,
    roster: db.prepare(`SELECT s.id, s.code, s.name, s.name_ar, a.status, a.note FROM enrollments e
      JOIN students s ON s.id=e.student_id LEFT JOIN attendance a ON a.class_id=e.class_id AND a.student_id=s.id AND a.date=?
      WHERE e.class_id=? AND s.active=1 ORDER BY s.name`).all(date, classId),
  });
});

app.post('/api/attendance', authenticate, requireRole('admin', 'teacher'), (req, res) => {
  const parsed = z.object({
    class_id: z.number().int().positive(), date: z.string().min(8),
    entries: z.array(z.object({ student_id: z.number().int().positive(), status: z.enum(['present', 'absent', 'late', 'excused']), note: z.string().optional() })).min(1),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Nothing to save' });
  const cls = db.prepare('SELECT id FROM classes WHERE id=?').get(parsed.data.class_id);
  if (!cls) return res.status(404).json({ error: 'Class not found' });
  const upsert = db.prepare(`INSERT INTO attendance (class_id, student_id, date, status, note) VALUES (?,?,?,?,?)
    ON CONFLICT(class_id, student_id, date) DO UPDATE SET status=excluded.status, note=excluded.note`);
  const tx = db.transaction(() => {
    for (const e of parsed.data.entries) upsert.run(parsed.data.class_id, e.student_id, parsed.data.date, e.status, e.note ?? null);
  });
  tx();
  res.json({ ok: true, saved: parsed.data.entries.length });
});

/* -------------------------------- assessments ---------------------------- */

app.get('/api/classes/:id/assessments', authenticate, (req, res) => {
  res.json(db.prepare('SELECT * FROM assessments WHERE class_id=? ORDER BY date DESC, id DESC').all(Number(req.params.id)));
});

app.post('/api/classes/:id/assessments', authenticate, requireRole('admin', 'teacher'), (req, res) => {
  const parsed = z.object({ title: z.string().min(1), title_ar: z.string().optional(), max_score: z.number().positive().default(100), date: z.string().default(today()) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Give the assessment a title' });
  const info = db.prepare('INSERT INTO assessments (class_id,title,title_ar,max_score,date) VALUES (?,?,?,?,?)')
    .run(Number(req.params.id), parsed.data.title, parsed.data.title_ar ?? null, parsed.data.max_score, parsed.data.date);
  res.status(201).json(db.prepare('SELECT * FROM assessments WHERE id=?').get(info.lastInsertRowid));
});

app.get('/api/assessments/:id', authenticate, (req, res) => {
  const assessment = db.prepare('SELECT a.*, c.name AS class_name, c.name_ar AS class_name_ar FROM assessments a JOIN classes c ON c.id=a.class_id WHERE a.id=?').get(Number(req.params.id));
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });
  const rows = db.prepare(`SELECT s.id, s.code, s.name, s.name_ar, sc.score FROM enrollments e
    JOIN students s ON s.id=e.student_id
    LEFT JOIN scores sc ON sc.assessment_id=? AND sc.student_id=s.id
    WHERE e.class_id=(SELECT class_id FROM assessments WHERE id=?) AND s.active=1 ORDER BY s.name`).all(Number(req.params.id), Number(req.params.id));
  res.json({ assessment, rows });
});

app.post('/api/assessments/:id/scores', authenticate, requireRole('admin', 'teacher'), (req, res) => {
  const assessmentId = Number(req.params.id);
  const assessment = db.prepare('SELECT * FROM assessments WHERE id=?').get(assessmentId) as { max_score: number } | undefined;
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });
  const parsed = z.object({ scores: z.array(z.object({ student_id: z.number().int().positive(), score: z.number().nullable() })) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check the scores' });
  const over = parsed.data.scores.find((s) => s.score !== null && (s.score < 0 || s.score > assessment.max_score));
  if (over) return res.status(400).json({ error: `A score cannot be above ${assessment.max_score}` });
  const upsert = db.prepare(`INSERT INTO scores (assessment_id, student_id, score) VALUES (?,?,?)
    ON CONFLICT(assessment_id, student_id) DO UPDATE SET score=excluded.score`);
  const tx = db.transaction(() => { for (const s of parsed.data.scores) upsert.run(assessmentId, s.student_id, s.score); });
  tx();
  res.json({ ok: true });
});

/* --------------------------------- fees ---------------------------------- */

app.get('/api/invoices', authenticate, (req, res) => {
  const status = String(req.query.status || 'all');
  res.json(db.prepare(`SELECT i.*, s.name AS student, s.name_ar, s.code AS student_code, s.level,
    COALESCE((SELECT SUM(amount) FROM payments p WHERE p.invoice_id=i.id),0) AS paid
    FROM invoices i JOIN students s ON s.id=i.student_id
    WHERE (? = 'all' OR i.status = ?) ORDER BY i.due_date DESC, i.id DESC LIMIT 200`).all(status, status));
});

app.post('/api/invoices', authenticate, requireRole('admin', 'accountant'), (req, res) => {
  const parsed = z.object({
    student_id: z.number().int().positive(), title: z.string().min(1), amount: z.number().positive(),
    due_date: z.string().min(8),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check the invoice fields' });
  const d = parsed.data;
  const info = db.prepare('INSERT INTO invoices (student_id,title,amount,due_date) VALUES (?,?,?,?)').run(d.student_id, d.title, d.amount, d.due_date);
  res.status(201).json(db.prepare('SELECT * FROM invoices WHERE id=?').get(info.lastInsertRowid));
});

app.post('/api/invoices/:id/payments', authenticate, requireRole('admin', 'accountant'), (req, res) => {
  const id = Number(req.params.id);
  const invoice = db.prepare('SELECT * FROM invoices WHERE id=?').get(id) as { amount: number; status: string } | undefined;
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
  if (invoice.status === 'paid' || invoice.status === 'waived') return res.status(409).json({ error: 'That invoice is already settled' });
  const parsed = z.object({ amount: z.number().positive(), method: z.enum(['cash', 'card', 'transfer']).default('cash'), note: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check the payment' });
  const paid = (db.prepare('SELECT COALESCE(SUM(amount),0) AS p FROM payments WHERE invoice_id=?').get(id) as { p: number }).p;
  const remaining = round2(invoice.amount - paid);
  if (parsed.data.amount > remaining + 0.001) return res.status(400).json({ error: `That is more than the ${remaining} still due` });
  const tx = db.transaction(() => {
    db.prepare('INSERT INTO payments (invoice_id, amount, method, note) VALUES (?,?,?,?)').run(id, round2(parsed.data.amount), parsed.data.method, parsed.data.note ?? null);
    const nowPaid = round2(paid + parsed.data.amount);
    db.prepare('UPDATE invoices SET status=? WHERE id=?').run(nowPaid >= invoice.amount - 0.001 ? 'paid' : 'partial', id);
  });
  tx();
  res.json({ ok: true, remaining: round2(remaining - parsed.data.amount) });
});

app.post('/api/invoices/:id/waive', authenticate, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const invoice = db.prepare('SELECT status FROM invoices WHERE id=?').get(id) as { status: string } | undefined;
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
  if (invoice.status === 'paid') return res.status(409).json({ error: 'That invoice is paid, it cannot be waived' });
  db.prepare("UPDATE invoices SET status='waived' WHERE id=?").run(id);
  res.json({ ok: true });
});

/* -------------------------------- reports -------------------------------- */

app.get('/api/reports', authenticate, requireRole('admin', 'accountant'), (req, res) => {
  const days = Math.min(Number(req.query.days || 30), 120);
  const collections = db.prepare(`SELECT date(created_at) AS day, SUM(amount) AS total FROM payments
    WHERE date(created_at) >= date('now', ?) GROUP BY 1 ORDER BY 1`).all(`-${days} days`);
  const byMethod = db.prepare(`SELECT method AS name, SUM(amount) AS total FROM payments
    WHERE date(created_at) >= date('now', ?) GROUP BY 1`).all(`-${days} days`);
  const outstandingByLevel = db.prepare(`SELECT s.level AS name,
    COALESCE(SUM(i.amount - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.invoice_id=i.id),0)),0) AS total
    FROM invoices i JOIN students s ON s.id=i.student_id WHERE i.status IN ('unpaid','partial') GROUP BY 1 ORDER BY total DESC`).all();
  const attendanceByClass = db.prepare(`SELECT c.name AS name,
    SUM(CASE WHEN a.status IN ('present','late') THEN 1 ELSE 0 END) AS present, COUNT(a.id) AS total
    FROM attendance a JOIN classes c ON c.id=a.class_id GROUP BY c.id ORDER BY c.name`).all();
  res.json({ days, collections, byMethod, outstandingByLevel, attendanceByClass });
});

/* -------------------------------- settings ------------------------------- */

app.get('/api/settings', authenticate, (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
});

app.put('/api/settings', authenticate, requireRole('admin'), (req, res) => {
  const parsed = z.record(z.string()).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Settings must be text values' });
  const tx = db.transaction(() => { for (const [k, v] of Object.entries(parsed.data)) setSetting(k, v); });
  tx();
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
});

app.get('/api/teachers', authenticate, (_req, res) => {
  res.json(db.prepare("SELECT id, name, email FROM users WHERE role IN ('teacher','admin') AND active=1 ORDER BY name").all());
});

export { getSetting };
