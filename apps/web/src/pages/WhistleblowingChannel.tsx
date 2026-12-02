import type { WhistleblowingCategory, WhistleblowingChannelDto, WhistleblowingLookupDto } from '@hr/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Copy, Download, KeyRound, Lock, Send, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { DemoBanner } from '../app/DemoBanner';
import { api } from '../lib/api';
import { saveBlob } from '../lib/download';
import { errorMessage } from '../lib/errors';
import { toast } from '../stores/toast';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Logo } from '../ui/Logo';
import { Segmented } from '../ui/Segmented';
import { Spinner } from '../ui/Spinner';
import { LegalLinks } from './Legal';

const area = 'edge w-full rounded-control bg-surface px-3 py-2.5 text-base focus:border-accent focus:ring-3 focus:ring-accent/20 focus:outline-none';

const longDate = (iso: string, lang: string | undefined): string => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

/**
 * Canal de denuncias (Ley 2/2023), público: enviar una comunicación, anónima o no, y seguirla con el código.
 * No usa la sesión aunque la haya: nada de lo que se haga aquí queda ligado a una cuenta.
 */
export function WhistleblowingChannel() {
  const { t } = useTranslation();
  const { orgId = '' } = useParams();
  const [tab, setTab] = useState<'send' | 'follow'>('send');
  const channel = useQuery({
    queryKey: ['whistleblowing-channel', orgId],
    queryFn: () => api<WhistleblowingChannelDto>(`/whistleblowing/channel/${orgId}`, { auth: false }),
    retry: false,
  });

  return (
    <div className="min-h-dvh">
      <DemoBanner />
      <div className="mx-auto w-full max-w-2xl px-5 py-8 sm:px-8 sm:py-12">
        <div className="mb-8">
          <Logo />
        </div>
        {channel.isPending ? (
          <div className="flex justify-center py-20 text-fg-subtle">
            <Spinner className="size-6" />
          </div>
        ) : !channel.data ? (
          <Card className="p-6 text-center">
            <p className="font-semibold">{t('channel.unavailable')}</p>
          </Card>
        ) : (
          <div className="animate-page space-y-5">
            <div>
              <h1 className="text-[28px] leading-tight font-bold tracking-tight">{t('channel.title')}</h1>
              <p className="mt-1 text-fg-muted">{channel.data.organization}</p>
            </div>
            <Card className="space-y-2 p-4 text-sm sm:p-5">
              <p className="flex gap-2 font-semibold">
                <Lock className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden="true" />
                {t('channel.confidential')}
              </p>
              <ul className="list-disc space-y-1 pl-6 text-fg-muted">
                <li>{t('channel.point1')}</li>
                <li>{t('channel.point2')}</li>
                <li>{t('channel.point3')}</li>
                <li>{t('channel.point4')}</li>
              </ul>
            </Card>
            <Segmented
              label={t('channel.title')}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'send', label: t('channel.send') },
                { value: 'follow', label: t('channel.follow') },
              ]}
            />
            {tab === 'send' ? <SendForm orgId={orgId} categories={channel.data.categories} /> : <Follow />}
            <section className="space-y-2 text-sm text-fg-muted">
              <h2 className="text-base font-bold text-fg">{t('channel.externalTitle')}</h2>
              <p>{t('channel.external')}</p>
              {channel.data.info && <p className="whitespace-pre-line">{channel.data.info}</p>}
              <p>
                <a className="font-semibold text-accent-text hover:underline" href="https://www.boe.es/eli/es/l/2023/02/20/2" target="_blank" rel="noreferrer">
                  {t('channel.law')}
                </a>
              </p>
            </section>
          </div>
        )}
        <LegalLinks className="mt-10" />
        <p className="mt-3 text-center text-sm">
          <Link to="/" className="font-medium text-fg-muted hover:underline">
            {t('channel.backApp')}
          </Link>
        </p>
      </div>
    </div>
  );
}

function SendForm({ orgId, categories }: { orgId: string; categories: WhistleblowingCategory[] }) {
  const { t } = useTranslation();
  // Sin categoría elegida de antemano: así nadie envía una comunicación mal clasificada sin darse cuenta.
  const [category, setCategory] = useState<WhistleblowingCategory | ''>('');
  const [description, setDescription] = useState('');
  const [anonymous, setAnonymous] = useState(true);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [sent, setSent] = useState<{ code: string; reference: string } | null>(null);
  const send = useMutation({
    mutationFn: () =>
      api<{ code: string; reference: string }>(`/whistleblowing/channel/${orgId}/reports`, {
        method: 'POST',
        auth: false,
        body: { category, description, anonymous, ...(anonymous ? {} : { name, ...(contact.trim() ? { contact } : {}) }) },
      }),
    onSuccess: setSent,
    onError: (e) => setError(errorMessage(t, e)),
  });

  if (sent) {
    return (
      <Card className="space-y-4 p-5">
        <p className="flex items-center gap-2 font-semibold text-success-text">
          <ShieldCheck className="size-5" />
          {t('channel.sentTitle', { reference: sent.reference })}
        </p>
        <p className="text-sm">{t('channel.sentCode')}</p>
        <p className="rounded-2xl bg-surface-2 px-4 py-4 text-center font-mono text-xl font-bold tracking-wider break-all" data-testid="channel-code">
          {sent.code}
        </p>
        <p className="text-sm font-medium text-warning-text">{t('channel.sentWarning')}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="secondary" icon={<Copy className="size-4" />} onClick={() => void navigator.clipboard?.writeText(sent.code).then(() => toast.success(t('channel.copied')))}>
            {t('channel.copy')}
          </Button>
          <Button
            variant="secondary"
            icon={<Download className="size-4" />}
            onClick={() => saveBlob(new Blob([`${t('channel.title')}\n${sent.reference}\n${sent.code}\n`], { type: 'text/plain;charset=utf-8' }), 'codigo-seguimiento.txt')}
          >
            {t('channel.download')}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-4 sm:p-5">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setError(undefined);
          send.mutate();
        }}
      >
        <div>
          <label htmlFor="wb-category" className="mb-1.5 block text-sm font-medium">
            {t('channel.category')}
          </label>
          <select id="wb-category" value={category} onChange={(e) => setCategory(e.target.value as WhistleblowingCategory)} className={`${area} h-12 py-0`}>
            <option value="" disabled>
              {t('channel.chooseCategory')}
            </option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {t(`channel.categories.${c}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="wb-description" className="mb-1.5 block text-sm font-medium">
            {t('channel.description')}
          </label>
          <textarea id="wb-description" rows={7} maxLength={10_000} value={description} onChange={(e) => setDescription(e.target.value)} className={area} />
          <p className="mt-1 text-xs text-fg-muted">{t('channel.descriptionHint')}</p>
        </div>
        <label className="flex items-start gap-2 text-sm font-medium">
          <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} className="mt-0.5 size-4" />
          <span>
            {t('channel.anonymous')}
            <span className="block font-normal text-fg-muted">{t('channel.anonymousHint')}</span>
          </span>
        </label>
        {!anonymous && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('channel.name')} value={name} onChange={(e) => setName(e.target.value)} />
            <Field label={t('channel.contact')} value={contact} onChange={(e) => setContact(e.target.value)} />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-danger-text">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" icon={<Send className="size-4" />} loading={send.isPending} disabled={!category || description.trim().length < 20}>
          {t('channel.submit')}
        </Button>
      </form>
    </Card>
  );
}

function Follow() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  const [code, setCode] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [report, setReport] = useState<WhistleblowingLookupDto | null>(null);
  const look = useMutation({
    mutationFn: () => api<WhistleblowingLookupDto>('/whistleblowing/lookup', { method: 'POST', auth: false, body: { code } }),
    onSuccess: setReport,
    onError: (e) => setError(errorMessage(t, e)),
  });
  const answer = useMutation({
    mutationFn: () => api<void>('/whistleblowing/lookup/messages', { method: 'POST', auth: false, body: { code, text: reply } }),
    onSuccess: () => {
      setReply('');
      toast.success(t('channel.replySent'));
      look.mutate();
    },
    onError: (e) => toast.error(errorMessage(t, e)),
  });

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setError(undefined);
            look.mutate();
          }}
        >
          <Field label={t('channel.code')} icon={<KeyRound />} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} error={error} />
          <Button type="submit" loading={look.isPending}>
            {t('channel.lookup')}
          </Button>
        </form>
      </Card>
      {report && (
        <Card className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{report.reference}</p>
            <Badge tone={report.status === 'CLOSED' ? 'success' : 'warning'}>{t(`channel.status.${report.status}`)}</Badge>
          </div>
          <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            <dt className="text-fg-muted">{t('channel.receivedAt')}</dt>
            <dd>{longDate(report.receivedAt, lang)}</dd>
            {report.status === 'RECEIVED' && (
              <>
                <dt className="text-fg-muted">{t('channel.acknowledgeBy')}</dt>
                <dd>{longDate(report.acknowledgeBy, lang)}</dd>
              </>
            )}
            {report.status !== 'CLOSED' && (
              <>
                <dt className="text-fg-muted">{t('channel.respondBy')}</dt>
                <dd>{longDate(report.respondBy, lang)}</dd>
              </>
            )}
            {report.outcome && (
              <>
                <dt className="text-fg-muted">{t('channel.outcomeLabel')}</dt>
                <dd>{t(`channel.outcome.${report.outcome}`)}</dd>
              </>
            )}
          </dl>
          {report.purged && <p className="text-sm text-fg-muted">{t('channel.purged')}</p>}
          <ul className="space-y-2">
            {report.messages.map((m, i) => (
              <li key={i} className={`rounded-2xl px-4 py-3 text-sm ${m.author === 'MANAGER' ? 'bg-accent-soft' : 'bg-surface-2'}`}>
                <p className="mb-1 text-xs font-semibold text-fg-muted">
                  {t(m.author === 'MANAGER' ? 'channel.fromManager' : 'channel.fromYou')} · {longDate(m.createdAt, lang)}
                </p>
                <p className="whitespace-pre-line">{m.text}</p>
              </li>
            ))}
          </ul>
          {report.status !== 'CLOSED' && !report.purged && (
            <form
              className="space-y-2"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (reply.trim()) answer.mutate();
              }}
            >
              <label htmlFor="wb-reply" className="block text-sm font-medium">
                {t('channel.reply')}
              </label>
              <textarea id="wb-reply" rows={3} maxLength={5000} value={reply} onChange={(e) => setReply(e.target.value)} className={area} />
              <Button type="submit" variant="secondary" loading={answer.isPending} disabled={!reply.trim()}>
                {t('channel.replySend')}
              </Button>
            </form>
          )}
        </Card>
      )}
    </div>
  );
}
