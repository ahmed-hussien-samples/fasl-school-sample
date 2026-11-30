import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/layout/page-header';
import { useToast } from '@/components/ui/toast';
import type { AttendanceRow, ClassRow } from '@/lib/types';

type Status = 'present' | 'absent' | 'late' | 'excused';
const statuses: Status[] = ['present', 'absent', 'late', 'excused'];
const tone: Record<Status, string> = {
  present: 'bg-emerald-600 text-white', absent: 'bg-red-600 text-white', late: 'bg-amber-500 text-white', excused: 'bg-slate-500 text-white',
};

export default function Attendance() {
  const { t, lang } = useI18n();
  const { push } = useToast();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [classId, setClassId] = useState(0);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => { api.get<ClassRow[]>('/classes').then((c) => { setClasses(c); setClassId(c[0]?.id || 0); }); }, []);
  useEffect(() => {
    if (!classId) return;
    api.get<{ roster: AttendanceRow[] }>(`/attendance?class_id=${classId}&date=${date}`).then((r) => { setRows(r.roster); setDirty(false); });
  }, [classId, date]);

  function mark(studentId: number, status: Status) {
    setRows((rs) => rs.map((r) => (r.id === studentId ? { ...r, status } : r)));
    setDirty(true);
  }
  function markAll() {
    setRows((rs) => rs.map((r) => ({ ...r, status: r.status || 'present' })));
    setDirty(true);
  }
  async function save() {
    const entries = rows.filter((r) => r.status).map((r) => ({ student_id: r.id, status: r.status as Status }));
    if (!entries.length) return;
    try { await api.post('/attendance', { class_id: classId, date, entries }); push(t('att.saved')); setDirty(false); }
    catch (e) { push((e as Error).message, 'error'); }
  }

  const counts = statuses.map((s) => ({ s, n: rows.filter((r) => r.status === s).length }));

  return (
    <div>
      <PageHeader title={t('att.title')} subtitle={t('att.subtitle')} actions={
        <Button size="sm" onClick={save} disabled={!dirty || !rows.length}><Check className="h-4 w-4" />{t('att.save')}</Button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5"><Label>{t('att.class')}</Label>
          <Select value={classId} onChange={(e) => setClassId(Number(e.target.value))}>
            {classes.map((c) => <option key={c.id} value={c.id}>{lang === 'ar' ? c.name_ar : c.name} · {t(`day.${c.day_of_week}` as 'day.0')} {c.start_time}</option>)}
          </Select></div>
        <div className="space-y-1.5"><Label>{t('common.date')}</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="flex items-end"><Button variant="outline" size="sm" onClick={markAll} className="w-full">{t('att.markAll')}</Button></div>
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="whitespace-nowrap">{t('cls.roster')}</CardTitle>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {counts.map((c) => <span key={c.s} className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{t(`att.${c.s}` as 'att.present')} {c.n}</span>)}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {rows.length === 0 ? <p className="px-5 py-10 text-center text-xs text-muted-foreground">{t('att.empty')}</p> : (
            <ul className="divide-y divide-border">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 sm:px-5">
                  <div className="min-w-0 flex-1 basis-full sm:basis-0">
                    <p className="truncate text-sm font-medium">{lang === 'ar' ? r.name_ar : r.name}</p>
                    <p className="text-[11px] text-muted-foreground">{r.code}</p>
                  </div>
                  <div className="flex gap-1">
                    {statuses.map((s) => (
                      <button key={s} onClick={() => mark(r.id, s)} className={cn('rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors', r.status === s ? tone[s] : 'border border-border text-muted-foreground hover:bg-muted')}>
                        {t(`att.${s}` as 'att.present')}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
