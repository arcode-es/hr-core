import { CREDENTIAL_KINDS, type CredentialDto, type CredentialKindId, type CredentialStatus, type MemberDto } from '@hr/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BadgeCheck, FileText, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, apiBlob } from '../lib/api';
import { cn } from '../lib/cn';
import { errorMessage } from '../lib/errors';
import { queryClient } from '../lib/query';
import { useSession, useWorkspace } from '../stores/session';
import { toast } from '../stores/toast';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { EmptyState, PageHeader } from '../ui/Page';
import { Segmented } from '../ui/Segmented';
import { Sheet } from '../ui/Sheet';
import { Spinner } from '../ui/Spinner';

type Filter = 'all' | 'EXPIRED' | 'EXPIRING';

const TONE: Record<CredentialStatus, 'danger' | 'warning' | 'success' | 'neutral'> = { EXPIRED: 'danger', EXPIRING: 'warning', VALID: 'success', NO_EXPIRY: 'neutral' };
const selectClass = 'edge h-12 w-full rounded-control bg-surface px-3 text-base focus:border-accent focus:ring-3 focus:ring-accent/20 focus:outline-none';

/** Lo que se edita en el formulario: alta, renovación (replaces) o cambio de uno existente (id). */
interface Draft {
  id?: string;
  replaces?: string;
  userId: string;
  kind: CredentialKindId;
  name: string;
  issuedOn: string;
  expiresOn: string;
  notes: string;
}

const formatDate = (date: string, lang: string | undefined): string =>
  new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

/** Formación y certificados: cada persona ve los suyos; quien supervisa, los de su gente, con su caducidad. */
export function Credentials() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  const ws = useWorkspace();
  const workspaceId = useSession((s) => s.workspaceId);
  const supervises = ws.kind === 'organization' && ws.role !== 'EMPLOYEE';
  const manages = ws.kind === 'organization' && (ws.role === 'ADMIN' || ws.role === 'MANAGER');
  const [filter, setFilter] = useState<Filter>('all');
  const [person, setPerson] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | undefined>();

  const { data, isPending } = useQuery({
    queryKey: ['credentials', workspaceId],
    queryFn: () => api<CredentialDto[]>('/credentials'),
    enabled: ws.kind === 'organization',
  });
  const members = useQuery({ queryKey: ['members', workspaceId], queryFn: () => api<MemberDto[]>('/members'), enabled: manages });
  const people = (members.data ?? []).filter((m) => m.active && m.role !== 'INSPECTOR');

  const done = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: ['credentials'] });
    setDraft(null);
    setFile(null);
    toast.success(message);
  };
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const fields = { kind: d.kind, name: d.name, issuedOn: d.issuedOn || null, expiresOn: d.expiresOn || null, notes: d.notes || null };
      if (d.id) return api<CredentialDto>(`/credentials/${d.id}`, { method: 'PATCH', body: fields });
      const form = new FormData();
      form.append('data', JSON.stringify({ ...fields, userId: d.userId, ...(d.replaces ? { replaces: d.replaces } : {}) }));
      if (file) form.append('file', file);
      return api<CredentialDto>('/credentials', { method: 'POST', body: form });
    },
    onSuccess: (_r, d) => done(t(d.id ? 'credentials.updated' : d.replaces ? 'credentials.renewed' : 'credentials.created')),
    onError: (e) => setError(errorMessage(t, e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<void>(`/credentials/${id}`, { method: 'DELETE' }),
    onSuccess: () => done(t('credentials.deleted')),
    onError: (e) => toast.error(errorMessage(t, e)),
  });
  const openFile = async (c: CredentialDto) => {
    try {
      const url = URL.createObjectURL(await apiBlob(`/credentials/${c.id}/file`));
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      toast.error(errorMessage(t, e));
    }
  };

  const all = data ?? [];
  const count = (s: CredentialStatus) => all.filter((c) => c.status === s).length;
  const shown = all.filter((c) => (filter === 'all' || c.status === filter) && (!person || c.person.id === person));
  const startNew = () => {
    setError(undefined);
    setFile(null);
    setDraft({ userId: person || people[0]?.userId || '', kind: 'SAFETY_TRAINING', name: '', issuedOn: '', expiresOn: '', notes: '' });
  };
  const when = (c: CredentialDto): string => {
    if (!c.expiresOn || c.daysLeft === null) return t('credentials.noExpiry');
    const date = formatDate(c.expiresOn, lang);
    if (c.daysLeft < 0) return t('credentials.expiredOn', { date });
    if (c.daysLeft === 0) return t('credentials.expiresToday');
    return t('credentials.expiresIn', { date, count: c.daysLeft });
  };

  return (
    <div className="animate-page space-y-4">
      <PageHeader
        title={t('credentials.title')}
        subtitle={t(supervises ? 'credentials.subtitleTeam' : 'credentials.subtitleMine')}
        action={
          manages ? (
            <Button icon={<Plus className="size-4" />} onClick={startNew}>
              {t('credentials.add')}
            </Button>
          ) : undefined
        }
      />

      {supervises && all.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {(['EXPIRED', 'EXPIRING', 'VALID'] as const).map((s) => (
            <Card key={s} className="p-3 text-center">
              <p className={cn('text-2xl font-bold', s === 'EXPIRED' ? 'text-danger-text' : s === 'EXPIRING' ? 'text-warning-text' : 'text-success-text')}>{count(s) + (s === 'VALID' ? count('NO_EXPIRY') : 0)}</p>
              <p className="text-xs font-medium text-fg-muted">{t(`credentials.summary.${s}`)}</p>
            </Card>
          ))}
        </div>
      )}

      {supervises && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Segmented
            label={t('credentials.filter')}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: t('credentials.all') },
              { value: 'EXPIRED', label: t('credentials.status.EXPIRED') },
              { value: 'EXPIRING', label: t('credentials.status.EXPIRING') },
            ]}
          />
          {manages && people.length > 0 && (
            <select aria-label={t('credentials.person')} value={person} onChange={(e) => setPerson(e.target.value)} className={cn(selectClass, 'sm:max-w-xs')}>
              <option value="">{t('credentials.everyone')}</option>
              {people.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.fullName}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <Card className="overflow-hidden">
        {isPending ? (
          <div className="flex justify-center py-14 text-fg-subtle">
            <Spinner className="size-6" />
          </div>
        ) : shown.length === 0 ? (
          <EmptyState icon={<BadgeCheck />} title={t('credentials.emptyTitle')} body={t(manages ? 'credentials.emptyTeam' : 'credentials.emptyMine')} />
        ) : (
          <ul>
            {shown.map((c, i) => (
              <li key={c.id} className={cn('flex flex-wrap items-start gap-3 px-4 py-3.5', i > 0 && 'edge-t')}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{c.name}</p>
                  <p className="mt-0.5 text-sm text-fg-muted">
                    {t(`credentials.kind.${c.kind}`)}
                    {supervises && ` · ${c.person.fullName}`}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                    <Badge tone={TONE[c.status]}>{t(`credentials.status.${c.status}`)}</Badge>
                    <span className="text-fg-muted">{when(c)}</span>
                  </p>
                  {c.notes && <p className="mt-1 text-xs text-fg-subtle">{c.notes}</p>}
                </div>
                <div className="flex flex-wrap gap-1">
                  {c.hasFile && (
                    <Button variant="ghost" size="sm" icon={<FileText className="size-4" />} onClick={() => void openFile(c)}>
                      {t('credentials.file')}
                    </Button>
                  )}
                  {manages && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<RefreshCw className="size-4" />}
                        onClick={() => {
                          setError(undefined);
                          setFile(null);
                          setDraft({ replaces: c.id, userId: c.person.id, kind: c.kind, name: c.name, issuedOn: '', expiresOn: '', notes: '' });
                        }}
                      >
                        {t('credentials.renew')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('credentials.edit', { name: c.name })}
                        icon={<Pencil className="size-4" />}
                        onClick={() => {
                          setError(undefined);
                          setDraft({ id: c.id, userId: c.person.id, kind: c.kind, name: c.name, issuedOn: c.issuedOn ?? '', expiresOn: c.expiresOn ?? '', notes: c.notes ?? '' });
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('credentials.delete', { name: c.name })}
                        icon={<Trash2 className="size-4" />}
                        loading={remove.isPending && remove.variables === c.id}
                        onClick={() => {
                          if (window.confirm(t('credentials.deleteConfirm', { name: c.name }))) remove.mutate(c.id);
                        }}
                      />
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Sheet
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={t(draft?.id ? 'credentials.editTitle' : draft?.replaces ? 'credentials.renewTitle' : 'credentials.addTitle')}
        description={draft?.replaces ? t('credentials.renewHint') : undefined}
      >
        {draft && (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setError(undefined);
              save.mutate(draft);
            }}
          >
            {!draft.id && !draft.replaces && (
              <div>
                <label htmlFor="credential-person" className="mb-1.5 block text-sm font-medium">
                  {t('credentials.person')}
                </label>
                <select id="credential-person" value={draft.userId} onChange={(e) => setDraft({ ...draft, userId: e.target.value })} className={selectClass}>
                  {people.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="credential-kind" className="mb-1.5 block text-sm font-medium">
                {t('credentials.kindLabel')}
              </label>
              <select id="credential-kind" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as CredentialKindId })} className={selectClass}>
                {CREDENTIAL_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`credentials.kind.${k}`)}
                  </option>
                ))}
              </select>
            </div>
            <Field label={t('credentials.name')} hint={t('credentials.nameHint')} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field type="date" label={t('credentials.issuedOn')} value={draft.issuedOn} onChange={(e) => setDraft({ ...draft, issuedOn: e.target.value })} />
              <Field type="date" label={t('credentials.expiresOn')} hint={t('credentials.expiresOnHint')} value={draft.expiresOn} onChange={(e) => setDraft({ ...draft, expiresOn: e.target.value })} />
            </div>
            {!draft.id && (
              <div>
                <label htmlFor="credential-file" className="mb-1.5 block text-sm font-medium">
                  {t('credentials.fileLabel')}
                </label>
                <input id="credential-file" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
              </div>
            )}
            <Field label={t('credentials.notes')} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            {error && (
              <p role="alert" className="text-sm font-medium text-danger-text">
                {error}
              </p>
            )}
            <Button type="submit" loading={save.isPending} className="w-full">
              {t('common.save')}
            </Button>
          </form>
        )}
      </Sheet>
    </div>
  );
}
