import { useEffect, useState } from 'react';
import { Plus, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/layout/page-header';
import { useToast } from '@/components/ui/toast';
import type { Invoice, Student } from '@/lib/types';

const tabs = ['all', 'unpaid', 'partial', 'paid'] as const;

export default function Fees() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { push } = useToast();
  const canEdit = user?.role !== 'teacher';
  const [tab, setTab] = useState<typeof tabs[number]>('all');
  const [rows, setRows] = useState<Invoice[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ student_id: 0, title: 'Term tuition', amount: '', due_date: new Date().toISOString().slice(0, 10) });
  const [payFor, setPayFor] = useState<Invoice | null>(null);
  const [pay, setPay] = useState({ amount: '', method: 'cash' });

  const load = () => api.get<Invoice[]>(`/invoices?status=${tab}`).then(setRows);
  useEffect(() => { load(); api.get<Student[]>('/students').then((s) => { setStudents(s); setForm((f) => ({ ...f, student_id: s[0]?.id || 0 })); }); }, [tab]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/invoices', { student_id: form.student_id, title: form.title, amount: Number(form.amount), due_date: form.due_date });
      setOpen(false); setForm({ ...form, amount: '' }); load(); push(t('common.saved'));
    } catch (err) { push((err as Error).message, 'error'); }
  }
  async function record(e: React.FormEvent) {
    e.preventDefault();
    if (!payFor) return;
    try {
      await api.post(`/invoices/${payFor.id}/payments`, { amount: Number(pay.amount), method: pay.method });
      setPayFor(null); setPay({ amount: '', method: 'cash' }); load(); push(t('common.saved'));
    } catch (err) { push((err as Error).message, 'error'); }
  }
  async function waive(inv: Invoice) {
    if (!window.confirm(t('fee.waiveConfirm'))) return;
    try { await api.post(`/invoices/${inv.id}/waive`); load(); } catch (e) { push((e as Error).message, 'error'); }
  }

  const remaining = (i: Invoice) => Math.max(0, Math.round((i.amount - i.paid) * 100) / 100);

  return (
    <div>
      <PageHeader title={t('fee.title')} subtitle={t('fee.subtitle')} actions={canEdit && <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t('fee.new')}</Button>} />
      <div className="mb-4 flex rounded-md border border-border p-0.5 sm:w-fit">
        {tabs.map((k) => (
          <button key={k} onClick={() => setTab(k)} className={cn('flex-1 rounded px-3 py-1 text-xs font-medium sm:flex-none', tab === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
            {k === 'all' ? t('fee.all') : t(`fee.status.${k}` as 'fee.status.unpaid')}
          </button>
        ))}
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <THead><TR><TH>{t('fee.student')}</TH><TH>{t('fee.invoice')}</TH><TH>{t('fee.dueDate')}</TH><TH className="text-end">{t('fee.amount')}</TH><TH className="text-end">{t('fee.paid')}</TH><TH className="text-end">{t('fee.balance')}</TH><TH>{t('common.status')}</TH><TH /></TR></THead>
            <TBody>
              {rows.map((i) => (
                <TR key={i.id}>
                  <TD className="font-medium">{lang === 'ar' ? i.name_ar : i.student}<span className="block text-[11px] font-normal text-muted-foreground">{i.student_code} · {i.level}</span></TD>
                  <TD>{i.title}</TD>
                  <TD className="text-muted-foreground">{formatDate(i.due_date, lang)}</TD>
                  <TD className="text-end tabular">{formatMoney(i.amount, lang)}</TD>
                  <TD className="text-end tabular text-muted-foreground">{formatMoney(i.paid, lang)}</TD>
                  <TD className={cn('text-end tabular', remaining(i) > 0 && 'font-medium')}>{formatMoney(remaining(i), lang)}</TD>
                  <TD><Badge variant={i.status === 'paid' ? 'green' : i.status === 'partial' ? 'amber' : i.status === 'waived' ? 'slate' : 'red'}>{t(`fee.status.${i.status}` as 'fee.status.unpaid')}</Badge></TD>
                  <TD className="text-end whitespace-nowrap">
                    {canEdit && (i.status === 'unpaid' || i.status === 'partial') && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => { setPayFor(i); setPay({ amount: String(remaining(i)), method: 'cash' }); }}><Wallet className="h-3.5 w-3.5" />{t('fee.record')}</Button>
                        {user?.role === 'admin' && <Button variant="ghost" size="sm" onClick={() => waive(i)}>{t('fee.waive')}</Button>}
                      </>
                    )}
                  </TD>
                </TR>
              ))}
              {rows.length === 0 && <TR><TD colSpan={8} className="py-10 text-center text-xs text-muted-foreground">{t('common.noResults')}</TD></TR>}
            </TBody>
          </Table>
        </div>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{t('fee.new')}</DialogTitle></DialogHeader>
          <form onSubmit={create} className="space-y-3">
            <div className="space-y-1.5"><Label>{t('fee.student')}</Label>
              <Select value={form.student_id} onChange={(e) => setForm({ ...form, student_id: Number(e.target.value) })}>
                {students.map((s) => <option key={s.id} value={s.id}>{lang === 'ar' ? s.name_ar : s.name} · {s.level}</option>)}
              </Select></div>
            <div className="space-y-1.5"><Label>{t('fee.invoiceTitle')}</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>{t('fee.amount')}</Label><Input type="number" min="1" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>{t('fee.dueDate')}</Label><Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
            </div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button type="submit">{t('common.save')}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!payFor} onOpenChange={(o) => !o && setPayFor(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{t('fee.record')}</DialogTitle></DialogHeader>
          <form onSubmit={record} className="space-y-3">
            <p className="text-xs text-muted-foreground">{payFor ? `${lang === 'ar' ? payFor.name_ar : payFor.student} · ${payFor.title}` : ''}</p>
            <div className="space-y-1.5"><Label>{t('fee.amount')}</Label><Input type="number" min="1" required value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t('fee.method')}</Label>
              <Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                <option value="cash">{t('fee.cash')}</option><option value="card">{t('fee.card')}</option><option value="transfer">{t('fee.transfer')}</option>
              </Select></div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setPayFor(null)}>{t('common.cancel')}</Button><Button type="submit">{t('common.save')}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
