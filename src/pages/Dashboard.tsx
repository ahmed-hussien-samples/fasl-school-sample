import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, ClipboardCheck, Users, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { formatDate, formatMoney } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/layout/page-header';

interface Dash {
  students: number; classes: number;
  attendance: { rate: number | null; marks: number };
  fees: { outstanding: number; collectedToday: number };
  collectionsByDay: { day: string; total: number }[];
  attendanceSeries: { date: string; present: number; total: number }[];
  todayClasses: { id: number; name: string; name_ar: string; subject: string; room: string | null; start_time: string; teacher: string | null; students: number }[];
  recentPayments: { id: number; amount: number; method: string; created_at: string; title: string; student: string; name_ar: string }[];
}

export default function Dashboard() {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const [d, setD] = useState<Dash | null>(null);
  useEffect(() => { api.get<Dash>('/dashboard').then(setD).catch(() => setD(null)); }, []);

  const stats = d ? [
    { label: t('dash.students'), value: String(d.students), icon: Users, hint: `${t('dash.classes')}: ${d.classes}` },
    { label: t('dash.attendance'), value: d.attendance.rate === null ? '—' : `${d.attendance.rate}%`, icon: ClipboardCheck, hint: d.attendance.rate === null ? t('dash.noRegister') : `${d.attendance.marks} ${t('att.mark')}` },
    { label: t('dash.outstanding'), value: formatMoney(d.fees.outstanding, lang), icon: Wallet, hint: `${t('dash.collected')}: ${formatMoney(d.fees.collectedToday, lang)}` },
    { label: t('dash.todayClasses'), value: String(d.todayClasses.length), icon: CalendarDays, hint: formatDate(new Date().toISOString(), lang, { weekday: 'long', day: 'numeric', month: 'long' }) },
  ] : [];
  const max = Math.max(1, ...(d?.collectionsByDay.map((x) => x.total) || [1]));

  return (
    <div>
      <PageHeader title={t('dash.greeting', { name: user?.name?.split(' ')[0] || '' })} subtitle={t('dash.subtitle')}
        actions={<Button size="sm" asChild><Link to="/attendance"><ClipboardCheck className="h-4 w-4" />{t('att.title')}</Link></Button>} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="min-w-0 overflow-hidden p-4 sm:p-5">
            <div className="flex items-start justify-between">
              <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary-soft text-accent-foreground"><s.icon className="h-4 w-4" /></span>
            </div>
            <p className="mt-3 break-words text-xl font-semibold tabular tracking-tight sm:text-2xl">{s.value}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{s.hint}</p>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>{t('dash.collections')}</CardTitle></CardHeader>
          <CardContent>
            <div className="flex h-40 items-end gap-1.5">
              {(d?.collectionsByDay || []).map((x) => (
                <div key={x.day} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                  <div className="w-full rounded-t bg-primary/85" style={{ height: `${Math.max(6, (x.total / max) * 120)}px` }} title={formatMoney(x.total, lang)} />
                  <span className="text-[10px] tabular text-muted-foreground">{new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric' }).format(new Date(x.day))}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t('dash.todayClasses')}</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            {(d?.todayClasses || []).length === 0 && <p className="text-xs text-muted-foreground">{t('dash.noClasses')}</p>}
            {(d?.todayClasses || []).map((c) => (
              <div key={c.id} className="flex items-start gap-2 text-xs">
                <span className="w-12 shrink-0 tabular text-muted-foreground">{c.start_time}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{lang === 'ar' ? c.name_ar : c.name}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{c.teacher} · {c.room} · {c.students} {t('nav.students').toLowerCase()}</span>
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4 overflow-hidden">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>{t('dash.recentPayments')}</CardTitle>
          <Button variant="ghost" size="sm" asChild className="text-xs"><Link to="/fees">{t('common.viewAll')} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" /></Link></Button>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y divide-border">
            {(d?.recentPayments || []).map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-accent-foreground"><Wallet className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{lang === 'ar' ? p.name_ar : p.student} <span className="font-normal text-muted-foreground">· {p.title}</span></p>
                  <p className="truncate text-[11px] text-muted-foreground">{t(`fee.${p.method}` as 'fee.cash')} · {formatDate(p.created_at, lang)}</p>
                </div>
                <span className="text-sm font-semibold tabular">{formatMoney(p.amount, lang)}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}