import { useEffect, useState } from 'react';
import { Plus, Save } from 'lucide-react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/layout/page-header';
import { useToast } from '@/components/ui/toast';
import type { Assessment, ClassRow, ScoreRow } from '@/lib/types';

export default function Grades() {
  const { t, lang } = useI18n();
  const { push } = useToast();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [classId, setClassId] = useState(0);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [current, setCurrent] = useState<Assessment | null>(null);
  const [rows, setRows] = useState<ScoreRow[]>([]);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', title_ar: '', max_score: '100', date: new Date().toISOString().slice(0, 10) });

  useEffect(() => { api.get<ClassRow[]>('/classes').then((c) => { setClasses(c); setClassId(c[0]?.id || 0); }); }, []);
  useEffect(() => { if (classId) api.get<Assessment[]>(`/classes/${classId}/assessments`).then((a) => { setAssessments(a); setCurrent(a[0] || null); }); }, [classId]);
  useEffect(() => {
    if (!current) { setRows([]); return; }
    api.get<{ rows: ScoreRow[] }>(`/assessments/${current.id}`).then((r) => {
      setRows(r.rows);
      setDraft(Object.fromEntries(r.rows.map((x) => [x.id, x.score === null ? '' : String(x.score)])));
    });
  }, [current]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await api.post<Assessment>(`/classes/${classId}/assessments`, { ...form, max_score: Number(form.max_score) || 100 });
      setOpen(false); setForm({ ...form, title: '', title_ar: '' });
      const list = await api.get<Assessment[]>(`/classes/${classId}/assessments`); setAssessments(list); setCurrent(created);
    } catch (err) { push((err as Error).message, 'error'); }
  }
  async function save() {
    if (!current) return;
    const scores = rows.map((r) => ({ student_id: r.id, score: draft[r.id] === '' ? null : Number(draft[r.id]) }));
    try { await api.post(`/assessments/${current.id}/scores`, { scores }); push(t('common.saved')); }
    catch (e) { push((e as Error).message, 'error'); }
  }

  const entered = Object.values(draft).filter((v) => v !== '').length;
  const avg = rows.length ? Math.round(rows.reduce((s, r) => s + (Number(draft[r.id]) || 0), 0) / Math.max(1, entered)) : 0;

  return (
    <div>
      <PageHeader title={t('gr.title')} subtitle={t('gr.subtitle')} actions={<>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t('gr.new')}</Button>
        <Button size="sm" onClick={save} disabled={!current || !rows.length}><Save className="h-4 w-4" />{t('gr.save')}</Button></>} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5"><Label>{t('att.class')}</Label>
          <Select value={classId} onChange={(e) => setClassId(Number(e.target.value))}>
            {classes.map((c) => <option key={c.id} value={c.id}>{lang === 'ar' ? c.name_ar : c.name}</option>)}
          </Select></div>
        <div className="space-y-1.5"><Label>{t('gr.assessment')}</Label>
          <Select value={current?.id || 0} onChange={(e) => setCurrent(assessments.find((a) => a.id === Number(e.target.value)) || null)}>
            {assessments.map((a) => <option key={a.id} value={a.id}>{lang === 'ar' && a.title_ar ? a.title_ar : a.title} · {formatDate(a.date, lang)}</option>)}
          </Select></div>
      </div>

      {!current ? <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-xs text-muted-foreground">{t('gr.noAssessments')}</p> : (
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{lang === 'ar' && current.title_ar ? current.title_ar : current.title}</CardTitle>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline">{t('gr.max')} {current.max_score}</Badge>
              <span>{t('gr.entered', { n: entered })}</span>
              {entered > 0 && <span className={cn('font-medium text-foreground')}>{t('gr.average')}: {avg}</span>}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <THead><TR><TH>{t('common.name')}</TH><TH>{t('stu.code')}</TH><TH className="w-32 text-end">{t('gr.score')}</TH></TR></THead>
                <TBody>
                  {rows.map((r) => (
                    <TR key={r.id}>
                      <TD className="font-medium">{lang === 'ar' ? r.name_ar : r.name}</TD>
                      <TD className="font-mono text-xs text-muted-foreground">{r.code}</TD>
                      <TD className="text-end">
                        <Input className="h-8 w-20 text-end" type="number" min="0" max={current.max_score} value={draft[r.id] ?? ''} onChange={(e) => setDraft({ ...draft, [r.id]: e.target.value })} />
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{t('gr.new')}</DialogTitle></DialogHeader>
          <form onSubmit={create} className="space-y-3">
            <div className="space-y-1.5"><Label>{t('gr.titleEn')}</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('gr.titleAr')}</Label><Input dir="rtl" value={form.title_ar} onChange={(e) => setForm({ ...form, title_ar: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>{t('gr.max')}</Label><Input type="number" min="1" value={form.max_score} onChange={(e) => setForm({ ...form, max_score: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>{t('common.date')}</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            </div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button type="submit">{t('common.save')}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
