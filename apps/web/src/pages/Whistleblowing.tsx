import { WHISTLEBLOWING_OUTCOMES, type WhistleblowingEventDto, type WhistleblowingOutcome, type WhistleblowingReportDetail, type WhistleblowingReportSummary } from '@hr/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Inbox, MessageSquareWarning } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { errorMessage } from '../lib/errors';
import { queryClient } from '../lib/query';
import { useSession, useWorkspace } from '../stores/session';
import { toast } from '../stores/toast';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState, PageHeader } from '../ui/Page';
import { Segmented } from '../ui/Segmented';
import { Spinner } from '../ui/Spinner';

const area = 'edge w-full rounded-control bg-surface px-3 py-2.5 text-base focus:border-accent focus:ring-3 focus:ring-accent/20 focus:outline-none';
const DAY = 86_400_000;

const shortDate = (iso: string, lang: string | undefined): string => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

/** El plazo que toca ahora: acusar recibo o responder, con aviso si vence pronto o ya venció. */
function Deadline({ r }: { r: WhistleblowingReportSummary }) {
  const { t, i18n } = useTranslation();
  if (r.status === 'CLOSED' || r.purged) return null;
  const ack = r.status === 'RECEIVED';
  const due = ack ? r.acknowledgeBy : r.respondBy;
  const left = Date.parse(due) - Date.now();
  const tone = left < 0 ? 'text-danger-text' : left < (ack ? 2 : 14) * DAY ? 'text-warning-text' : 'text-fg-muted';
  return <span className={cn('text-xs font-medium', tone)}>{t(ack ? 'whistle.ackBy' : 'whistle.respondBy', { date: shortDate(due, i18n.resolvedLanguage) })}</span>;
}

/** Canal de denuncias: solo para las personas responsables designadas por administración. */
export function Whistleblowing() {
  const { t } = useTranslation();
  const ws = useWorkspace();
  const workspaceId = useSession((s) => s.workspaceId);
  const allowed = ws.kind === 'organization' && !!ws.whistleblowing?.manager;
  const [tab, setTab] = useState<'reports' | 'log'>('reports');
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['whistleblowing', workspaceId], queryFn: () => api<WhistleblowingReportSummary[]>('/whistleblowing/reports'), enabled: allowed });
  if (!allowed) return <Navigate to="/" replace />;
  if (open) return <ReportView id={open} onBack={() => setOpen(null)} />;

  return (
    <div className="animate-page space-y-4">
      <PageHeader title={t('whistle.title')} subtitle={t('whistle.subtitle')} />
      <Segmented
        label={t('whistle.title')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'reports', label: t('whistle.reports') },
          { value: 'log', label: t('whistle.log') },
        ]}
      />
      {tab === 'log' ? (
        <EventLog />
      ) : (
        <Card className="overflow-hidden">
          {list.isPending ? (
            <div className="flex justify-center py-14 text-fg-subtle">
              <Spinner className="size-6" />
            </div>
          ) : (list.data ?? []).length === 0 ? (
            <EmptyState icon={<Inbox />} title={t('whistle.emptyTitle')} body={t('whistle.empty')} />
          ) : (
            <ul>
              {(list.data ?? []).map((r, i) => (
                <li key={r.id} className={cn(i > 0 && 'edge-t')}>
                  <button type="button" onClick={() => setOpen(r.id)} className="focus-ring flex w-full flex-wrap items-start gap-3 px-4 py-3.5 text-left hover:bg-surface-2">
                    <MessageSquareWarning className="mt-0.5 size-5 shrink-0 text-fg-muted" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">
                        {r.reference} · {t(`channel.categories.${r.category}`)}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-2">
                        <Badge tone={r.status === 'CLOSED' ? 'success' : r.status === 'RECEIVED' ? 'danger' : 'warning'}>{t(`channel.status.${r.status}`)}</Badge>
                        {r.awaitingReply && <Badge tone="accent">{t('whistle.newMessage')}</Badge>}
                        {r.purged && <Badge>{t('whistle.purgedShort')}</Badge>}
                        <Deadline r={r} />
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function ReportView({ id, onBack }: { id: string; onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  const workspaceId = useSession((s) => s.workspaceId);
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [outcome, setOutcome] = useState<WhistleblowingOutcome>('FOUNDED');
  const [note, setNote] = useState('');
  const [panel, setPanel] = useState<'none' | 'extend' | 'close'>('none');
  const { data: r } = useQuery({ queryKey: ['whistleblowing', workspaceId, id], queryFn: () => api<WhistleblowingReportDetail>(`/whistleblowing/reports/${id}`) });
  const done = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: ['whistleblowing'] });
    setPanel('none');
    toast.success(message);
  };
  const call = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) => api<unknown>(`/whistleblowing/reports/${id}/${path}`, { method: 'POST', body }),
    onSuccess: (_d, v) => {
      if (v.path === 'messages') setText('');
      done(t(`whistle.done.${v.path}`));
    },
    onError: (e) => toast.error(errorMessage(t, e)),
  });
  if (!r)
    return (
      <div className="flex justify-center py-20 text-fg-subtle">
        <Spinner className="size-6" />
      </div>
    );
  const active = r.status !== 'CLOSED' && !r.purged;

  return (
    <div className="animate-page space-y-4">
      <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={onBack}>
        {t('whistle.back')}
      </Button>
      <PageHeader title={`${r.reference} · ${t(`channel.categories.${r.category}`)}`} subtitle={t('whistle.received', { date: shortDate(r.receivedAt, lang) })} />
      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={r.status === 'CLOSED' ? 'success' : r.status === 'RECEIVED' ? 'danger' : 'warning'}>{t(`channel.status.${r.status}`)}</Badge>
          {r.outcome && <Badge>{t(`channel.outcome.${r.outcome}`)}</Badge>}
          {r.extended && <Badge tone="accent">{t('whistle.extended')}</Badge>}
          <Deadline r={r} />
        </div>
        <p className="text-sm font-medium">{r.anonymous ? t('whistle.anonymous') : t('whistle.identified', { name: r.reporter?.name ?? '—', contact: r.reporter?.contact ?? '—' })}</p>
        {r.purged ? <p className="text-sm text-fg-muted">{t('whistle.purged')}</p> : <p className="whitespace-pre-line">{r.description}</p>}
      </Card>

      {active && (
        <div className="flex flex-wrap gap-2">
          {r.status === 'RECEIVED' && (
            <Button loading={call.isPending && call.variables?.path === 'acknowledge'} onClick={() => call.mutate({ path: 'acknowledge' })}>
              {t('whistle.acknowledge')}
            </Button>
          )}
          {r.status !== 'IN_PROGRESS' && (
            <Button variant="secondary" loading={call.isPending && call.variables?.path === 'status'} onClick={() => call.mutate({ path: 'status', body: { status: 'IN_PROGRESS' } })}>
              {t('whistle.investigate')}
            </Button>
          )}
          {!r.extended && (
            <Button variant="ghost" onClick={() => setPanel('extend')}>
              {t('whistle.extend')}
            </Button>
          )}
          <Button variant="ghost" onClick={() => setPanel('close')}>
            {t('whistle.close')}
          </Button>
        </div>
      )}

      {panel === 'extend' && (
        <Card className="space-y-2 p-4">
          <label htmlFor="wb-reason" className="block text-sm font-medium">
            {t('whistle.extendReason')}
          </label>
          <textarea id="wb-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={area} />
          <Button loading={call.isPending} onClick={() => call.mutate({ path: 'extend', body: { reason } })}>
            {t('whistle.extendConfirm')}
          </Button>
        </Card>
      )}
      {panel === 'close' && (
        <Card className="space-y-2 p-4">
          <label htmlFor="wb-outcome" className="block text-sm font-medium">
            {t('channel.outcomeLabel')}
          </label>
          <select id="wb-outcome" value={outcome} onChange={(e) => setOutcome(e.target.value as WhistleblowingOutcome)} className={`${area} h-12 py-0`}>
            {WHISTLEBLOWING_OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {t(`channel.outcome.${o}`)}
              </option>
            ))}
          </select>
          <label htmlFor="wb-note" className="block text-sm font-medium">
            {t('whistle.closeNote')}
          </label>
          <textarea id="wb-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={area} />
          <Button loading={call.isPending} onClick={() => call.mutate({ path: 'status', body: { status: 'CLOSED', outcome, ...(note.trim() ? { note } : {}) } })}>
            {t('whistle.closeConfirm')}
          </Button>
        </Card>
      )}

      <section className="space-y-2">
        <h2 className="text-base font-bold">{t('whistle.messages')}</h2>
        {r.messages.length === 0 && <p className="text-sm text-fg-muted">{t('whistle.noMessages')}</p>}
        <ul className="space-y-2">
          {r.messages.map((m, i) => (
            <li key={i} className={`rounded-2xl px-4 py-3 text-sm ${m.author === 'MANAGER' ? 'bg-accent-soft' : 'bg-surface-2'}`}>
              <p className="mb-1 text-xs font-semibold text-fg-muted">
                {t(m.author === 'MANAGER' ? 'whistle.fromChannel' : 'whistle.fromInformant')} · {shortDate(m.createdAt, lang)}
              </p>
              <p className="whitespace-pre-line">{m.text}</p>
            </li>
          ))}
        </ul>
        {active && (
          <form
            className="space-y-2"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) call.mutate({ path: 'messages', body: { text } });
            }}
          >
            <label htmlFor="wb-message" className="block text-sm font-medium">
              {t('whistle.write')}
            </label>
            <textarea id="wb-message" rows={3} value={text} onChange={(e) => setText(e.target.value)} className={area} />
            <Button type="submit" variant="secondary" disabled={!text.trim()} loading={call.isPending && call.variables?.path === 'messages'}>
              {t('whistle.send')}
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}

/** Libro-registro: qué se hizo y cuándo, sin el contenido. */
function EventLog() {
  const { t, i18n } = useTranslation();
  const workspaceId = useSession((s) => s.workspaceId);
  const { data, isPending } = useQuery({ queryKey: ['whistleblowing', workspaceId, 'log'], queryFn: () => api<WhistleblowingEventDto[]>('/whistleblowing/log') });
  const when = new Intl.DateTimeFormat(i18n.resolvedLanguage, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <Card className="overflow-hidden">
      <p className="edge-b px-4 py-2.5 text-xs text-fg-muted">{t('whistle.logHint')}</p>
      {isPending ? (
        <div className="flex justify-center py-10 text-fg-subtle">
          <Spinner className="size-6" />
        </div>
      ) : (
        <ul>
          {(data ?? []).map((e, i) => (
            <li key={e.id} className={cn('flex flex-wrap gap-x-3 px-4 py-2.5 text-sm', i > 0 && 'edge-t')}>
              <span className="w-40 shrink-0 text-fg-muted tabular-nums">{when.format(new Date(e.createdAt))}</span>
              <span className="min-w-0 flex-1">
                {e.reportRef && <strong>{e.reportRef} · </strong>}
                {t(`whistle.event.${e.kind}`, { defaultValue: e.kind })}
                {e.actor && <span className="text-fg-muted"> · {e.actor}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
