import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/layout/page-header';
import { useToast } from '@/components/ui/toast';
import type { ClassRow, Student, Teacher } from '@/lib/types';

const blank = { name: '', name_ar: '', subject: '', teacher_id: 0, room: '', level: 'Grade 1', capacity: '20', day_of_week: '0', start_time: '09:00', duration_minutes: '60' };

export default function Classes() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { push } = useToast();
  const canEdit = user?.role === 'admin';
  const [rows, setRows] = useState<ClassRow[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ClassRow | null>(null);
  const [form, setForm] = useState(blank);
  const [roster, setRoster] = useState<ClassRow | null>(null);
  const [rosterRows, setRosterRows] = useState<Student[]>([]);
  const [pick, setPick] = useState<number[]>([]);

  const load = () => api.get<ClassRow[]>('/classes').then(setRows);
  useEffect(() => { load(); api.get<Teacher[]>('/teachers').then(setTeachers); api.get<Student[]>('/students').then(setStudents); }, []);

  async function openRoster(c: ClassRow) {
    setRoster(c); setPick([]);
    const list = await api.get<Student[]>(`/classes/${c.id}/roster`);
    setRosterRows(list);
  }
  function openNew() { setEditing(null); setForm({ ...blank, teacher_id: teachers[0]?.id || 0 }); setOpen(true); }
  function openEdit(c: ClassRow) {
    setEditing(c);
    setForm({ name: c.name, name_ar: c.name_ar, subject: c.subject, teacher_id: c.teacher_id || 0, room: c.room || '', level: c.level, capacity: String(c.capacity), day_of_week: String(c.day_of_week), start_time: c.start_time, duration_minutes: String(c.duration_minutes) });
    setOpen(true);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = { ...form, teacher_id: form.teacher_id || null, capacity: Number(form.capacity) || 20, day_of_week: Number(form.day_of_week), duration_minutes: Number(form.duration_minutes) || 60 };
    try {
      if (editing) await api.patch(`/classes/${editing.id}`, body); else await api.post('/classes', body);
      push(t('common.saved')); setOpen(false); load();
    } catch (err) { push((err as Error).message, 'error'); }
  }
  async function remove(c: ClassRow) {
    if (!window.confirm(t('cls.deleteConfirm'))) return;
    await api.del(`/classes/${c.id}`); load();
  }
  async function enroll() {
    if (!roster || pick.length === 0) return;
    try {
      await api.post(`/classes/${roster.id}/enroll`, { student_ids: pick });
      const list = await api.get<Student[]>(`/classes/${roster.id}/roster`); setRosterRows(list); setPick([]); load();
    } catch (err) { push((err as Error).message, 'error'); }
  }
  async function unenroll(studentId: number) {
    if (!roster) return;
    await api.del(`/classes/${roster.id}/enroll/${studentId}`);
    setRosterRows(await api.get<Student[]>(`/classes/${roster.id}/roster`)); load();
  }

  const days = [0, 1, 2, 3, 4, 5, 6];

  return (
    <div>
      <PageHeader title={t('cls.title')} subtitle={t('cls.subtitle')} actions={canEdit && <Button size="sm" onClick={openNew}><Plus className="h-4 w-4" />{t('cls.new')}</Button>} />
      <div className="space-y-5">
        {days.map((day) => {
          const list = rows.filter((c) => c.day_of_week === day);
          if (!list.length) return null;
          return (
            <section key={day}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t(`day.${day}` as 'day.0')}</h2>
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((c) => (
                  <Card key={c.id} className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{lang === 'ar' ? c.name_ar : c.name}</p>
                        <p className="truncate text-[11px] text-muted-foreground">{c.subject} · {c.teacher || '—'}</p>
                      </div>
                      <span className="shrink-0 text-xs tabular text-muted-foreground">{c.start_time}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Badge variant="outline">{c.level}</Badge>
                      <Badge variant={c.students && c.students >= c.capacity ? 'amber' : 'green'}>{t('cls.enrolled', { n: c.students || 0 })}</Badge>
                      {c.room && <span>{c.room}</span>}
                    </div>
                    <div className="mt-2.5 flex items-center gap-1">
                      <Button variant="outline" size="sm" onClick={() => openRoster(c)}><Users className="h-3.5 w-3.5" />{t('cls.roster')}</Button>
                      {canEdit && <><Button variant="ghost" size="icon" onClick={() => openEdit(c)} aria-label={t('common.edit')}><Pencil className="h-3.5 w-3.5" /></Button><Button variant="ghost" size="icon" onClick={() => remove(c)} aria-label={t('common.delete')}><Trash2 className="h-3.5 w-3.5" /></Button></>}
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? t('cls.edit') : t('cls.new')}</DialogTitle></DialogHeader>
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>{t('cls.nameEn')}</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('cls.nameAr')}</Label><Input required dir="rtl" value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('cls.subject')}</Label><Input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('cls.teacher')}</Label><Select value={form.teacher_id} onChange={(e) => setForm({ ...form, teacher_id: Number(e.target.value) })}>{teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></div>
            <div className="space-y-1.5"><Label>{t('cls.day')}</Label><Select value={form.day_of_week} onChange={(e) => setForm({ ...form, day_of_week: e.target.value })}>{days.map((d) => <option key={d} value={d}>{t(`day.${d}` as 'day.0')}</option>)}</Select></div>
            <div className="space-y-1.5"><Label>{t('cls.start')}</Label><Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('cls.duration')}</Label><Input type="number" min="15" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('cls.capacity')}</Label><Input type="number" min="1" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('cls.room')}</Label><Input value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('common.level')}</Label><Input value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} /></div>
            <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button type="submit">{t('common.save')}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!roster} onOpenChange={(o) => !o && setRoster(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{roster ? (lang === 'ar' ? roster.name_ar : roster.name) : ''} · {t('cls.roster')}</DialogTitle></DialogHeader>
          <ul className="divide-y divide-border rounded-md border border-border">
            {rosterRows.map((s) => (
              <li key={s.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{lang === 'ar' ? s.name_ar : s.name} <span className="text-[11px] text-muted-foreground">{s.code}</span></span>
                {canEdit && <Button variant="ghost" size="sm" onClick={() => unenroll(s.id)}>{t('cls.remove')}</Button>}
              </li>
            ))}
            {rosterRows.length === 0 && <li className="px-3 py-6 text-center text-xs text-muted-foreground">{t('cls.noStudents')}</li>}
          </ul>
          {canEdit && (
            <div className="space-y-2 border-t border-border pt-3">
              <Label>{t('cls.enroll')}</Label>
              <div className="max-h-40 overflow-y-auto rounded-md border border-border p-2">
                {students.filter((s) => !rosterRows.some((r) => r.id === s.id)).map((s) => (
                  <label key={s.id} className={cn('flex items-center gap-2 rounded px-1 py-1 text-xs', 'hover:bg-muted')}>
                    <input type="checkbox" checked={pick.includes(s.id)} onChange={(e) => setPick((p) => e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id))} />
                    <span className="truncate">{lang === 'ar' ? s.name_ar : s.name}</span>
                    <span className="text-[11px] text-muted-foreground">{s.level}</span>
                  </label>
                ))}
              </div>
              <Button size="sm" onClick={enroll} disabled={pick.length === 0}><UserPlus className="h-3.5 w-3.5" />{t('cls.enroll')}</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
