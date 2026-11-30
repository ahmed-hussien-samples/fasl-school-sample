import { useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { formatDate, formatMoney } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/layout/page-header';
import { useToast } from '@/components/ui/toast';
import type { Student } from '@/lib/types';

const blank = { code: '', name: '', name_ar: '', level: 'Grade 1', guardian: '', phone: '', email: '' };
const levels = ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4'];

export default function Students() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { push } = useToast();
  const canEdit = user?.role !== 'teacher';
  const [rows, setRows] = useState<Student[]>([]);
  const [q, setQ] = useState('');
  const [level, setLevel] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState(blank);

  const load = () => api.get<Student[]>(`/students?q=${encodeURIComponent(q)}&level=${encodeURIComponent(level)}`).then(setRows);
  useEffect(() => { load(); }, [q, level]);

  function openNew() { setEditing(null); setForm(blank); setOpen(true); }
  function openEdit(s: Student) {
    setEditing(s);
    setForm({ code: s.code, name: s.name, name_ar: s.name_ar, level: s.level, guardian: s.guardian || '', phone: s.phone || '', email: s.email || '' });
    setOpen(true);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editing) await api.patch(`/students/${editing.id}`, form); else await api.post('/students', form);
      push(t('common.saved')); setOpen(false); load();
    } catch (err) { push((err as Error).message, 'error'); }
  }
  async function remove(s: Student) {
    if (!window.confirm(t('stu.deleteConfirm'))) return;
    await api.del(`/students/${s.id}`); load();
  }

  return (
    <div>
      <PageHeader title={t('stu.title')} subtitle={t('stu.subtitle')} actions={canEdit && <Button size="sm" onClick={openNew}><Plus className="h-4 w-4" />{t('stu.new')}</Button>} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1"><Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="ps-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('common.search')} /></div>
        <Select value={level} onChange={(e) => setLevel(e.target.value)} className="sm:w-48">
          <option value="">{t('stu.filterLevel')}</option>
          {levels.map((l) => <option key={l} value={l}>{l}</option>)}
        </Select>
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <THead><TR><TH>{t('common.name')}</TH><TH>{t('stu.code')}</TH><TH>{t('common.level')}</TH><TH className="hidden sm:table-cell">{t('stu.guardian')}</TH><TH className="hidden text-end sm:table-cell">{t('stu.classes')}</TH><TH className="text-end">{t('stu.balance')}</TH>{canEdit && <TH />}</TR></THead>
            <TBody>
              {rows.map((s) => (
                <TR key={s.id}>
                  <TD className="font-medium">{lang === 'ar' ? s.name_ar : s.name}<span className="block text-[11px] font-normal text-muted-foreground">{formatDate(s.enrolled_at, lang)}</span></TD>
                  <TD className="font-mono text-xs text-muted-foreground">{s.code}</TD>
                  <TD className="whitespace-nowrap">{s.level}</TD>
                  <TD className="hidden text-muted-foreground sm:table-cell">{s.guardian}<span className="block text-[11px]" dir="ltr">{s.phone}</span></TD>
                  <TD className="hidden text-end tabular sm:table-cell">{s.classes}</TD>
                  <TD className={`text-end tabular ${s.due && s.due > 0 ? 'font-medium text-destructive' : 'text-muted-foreground'}`}>{formatMoney(s.due || 0, lang)}</TD>
                  {canEdit && <TD className="text-end"><Button variant="ghost" size="icon" onClick={() => openEdit(s)} aria-label={t('common.edit')}><Pencil className="h-3.5 w-3.5" /></Button>{user?.role === 'admin' && <Button variant="ghost" size="icon" onClick={() => remove(s)} aria-label={t('common.delete')}><Trash2 className="h-3.5 w-3.5" /></Button>}</TD>}
                </TR>
              ))}
              {rows.length === 0 && <TR><TD colSpan={7} className="py-10 text-center text-xs text-muted-foreground">{t('common.noResults')}</TD></TR>}
            </TBody>
          </Table>
        </div>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? t('stu.edit') : t('stu.new')}</DialogTitle></DialogHeader>
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>{t('stu.nameEn')}</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('stu.nameAr')}</Label><Input required dir="rtl" value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('stu.code')}</Label><Input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('common.level')}</Label><Select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>{levels.map((l) => <option key={l} value={l}>{l}</option>)}</Select></div>
            <div className="space-y-1.5"><Label>{t('stu.guardian')}</Label><Input value={form.guardian} onChange={(e) => setForm({ ...form, guardian: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('common.phone')}</Label><Input dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label>{t('common.email')}</Label><Input dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button type="submit">{t('common.save')}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
