import { API_KEY_EXPIRY_DAYS, type ApiKeyAccessId, type ApiKeyDto, type CreatedApiKeyDto } from '@hr/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Copy, ExternalLink, KeyRound, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { queryClient } from '../lib/query';
import { useSession } from '../stores/session';
import { toast } from '../stores/toast';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, SectionTitle } from '../ui/Card';
import { Field } from '../ui/Field';
import { Segmented } from '../ui/Segmented';
import { Sheet } from '../ui/Sheet';
import { Spinner } from '../ui/Spinner';
import { selectClass } from '../ui/Switch';

const DOCS = 'https://arcode-es.github.io/hr-core';
const TONE = { ACTIVE: 'success', REVOKED: 'neutral', EXPIRED: 'warning', ORPHANED: 'danger' } as const;

/** Empresa › API: claves para conectar otras herramientas. Solo administración. */
export function ApiKeysSettings() {
  const { t, i18n } = useTranslation();
  const workspaceId = useSession((s) => s.workspaceId);
  const list = useQuery({ queryKey: ['api-keys', workspaceId], queryFn: () => api<ApiKeyDto[]>('/api-keys') });
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedApiKeyDto | null>(null);
  const revoke = useMutation({
    mutationFn: (id: string) => api<void>(`/api-keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['api-keys'] }),
    onError: (e) => toast.error(errorMessage(t, e)),
  });
  const date = (iso: string) => new Intl.DateTimeFormat(i18n.resolvedLanguage, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
  const docs = `${DOCS}/${i18n.resolvedLanguage === 'en' ? 'en' : 'es'}/api/`;

  return (
    <section aria-labelledby="company-api">
      <SectionTitle id="company-api" className="mb-2.5">
        {t('apiKeys.title')}
      </SectionTitle>
      <Card className="space-y-4 p-4 sm:p-5">
        <p className="text-sm text-fg-muted">
          {t('apiKeys.desc')}{' '}
          <a href={docs} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent-text underline">
            {t('apiKeys.docs')}
            <ExternalLink className="size-3.5" />
          </a>
        </p>
        {list.isPending ? (
          <div className="flex justify-center py-6 text-fg-subtle">
            <Spinner />
          </div>
        ) : (list.data ?? []).length === 0 ? (
          <p className="py-2 text-center text-sm text-fg-muted">{t('apiKeys.empty')}</p>
        ) : (
          <ul className="divide-y divide-border">
            {(list.data ?? []).map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                  <KeyRound className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold">{k.name}</span>
                    <Badge tone={TONE[k.status]}>{t(`apiKeys.status.${k.status}`)}</Badge>
                    <Badge>{t(`apiKeys.access.${k.access}`)}</Badge>
                  </span>
                  <span className="block truncate text-xs text-fg-muted">
                    <span className="font-mono">hrc_{k.prefix}_…</span> · {t('apiKeys.createdBy', { name: k.createdBy.fullName, date: date(k.createdAt) })}
                  </span>
                  <span className="block truncate text-xs text-fg-muted">
                    {k.lastUsedAt ? t('apiKeys.lastUsed', { date: date(k.lastUsedAt) }) : t('apiKeys.neverUsed')}
                    {k.expiresAt && ` · ${t(k.status === 'EXPIRED' ? 'apiKeys.expired' : 'apiKeys.expires', { date: date(k.expiresAt) })}`}
                  </span>
                </span>
                {k.status !== 'REVOKED' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={revoke.isPending && revoke.variables === k.id}
                    onClick={() => window.confirm(t('apiKeys.revokeConfirm', { name: k.name })) && revoke.mutate(k.id)}
                    aria-label={t('apiKeys.revoke', { name: k.name })}
                    icon={<Trash2 className="size-4" />}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        <Button variant="secondary" block icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
          {t('apiKeys.create')}
        </Button>
      </Card>

      <Sheet open={creating} onClose={() => setCreating(false)} title={t('apiKeys.createTitle')} description={t('apiKeys.createHint')}>
        {creating && (
          <CreateKeyForm
            onCreated={(c) => {
              setCreating(false);
              setCreated(c);
            }}
          />
        )}
      </Sheet>
      <Sheet open={!!created} onClose={() => setCreated(null)} title={t('apiKeys.createdTitle')} description={created?.key.name}>
        {created && (
          <div className="space-y-4 pb-1">
            <p className="text-sm text-fg-muted">{t('apiKeys.createdHint')}</p>
            <p className="rounded-xl bg-surface-2 px-3 py-2 font-mono text-sm break-all select-all" data-testid="api-key-token">
              {created.token}
            </p>
            <Button
              variant="secondary"
              block
              icon={<Copy className="size-4" />}
              onClick={() =>
                void navigator.clipboard.writeText(created.token).then(
                  () => toast.success(t('apiKeys.copied')),
                  () => toast.error(t('apiKeys.copyFailed')),
                )
              }
            >
              {t('apiKeys.copy')}
            </Button>
            <Button block onClick={() => setCreated(null)}>
              {t('apiKeys.saved')}
            </Button>
          </div>
        )}
      </Sheet>
    </section>
  );
}

function CreateKeyForm({ onCreated }: { onCreated: (c: CreatedApiKeyDto) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [access, setAccess] = useState<ApiKeyAccessId>('READ');
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState<string | undefined>();
  const create = useMutation({
    mutationFn: () => api<CreatedApiKeyDto>('/api-keys', { method: 'POST', body: { name: name.trim(), access, ...(expiry ? { expiresInDays: Number(expiry) } : {}) } }),
    onSuccess: (c) => {
      void queryClient.invalidateQueries({ queryKey: ['api-keys'] });
      onCreated(c);
    },
    onError: (e) => setError(errorMessage(t, e)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    if (name.trim()) create.mutate();
  };
  return (
    <form className="space-y-4" noValidate onSubmit={submit}>
      <Field label={t('apiKeys.name')} placeholder={t('apiKeys.namePlaceholder')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      <div className="space-y-1.5">
        <span className="block text-sm font-medium">{t('apiKeys.accessLabel')}</span>
        <Segmented
          label={t('apiKeys.accessLabel')}
          value={access}
          onChange={setAccess}
          options={[
            { value: 'READ', label: t('apiKeys.access.READ') },
            { value: 'FULL', label: t('apiKeys.access.FULL') },
          ]}
        />
        <p className="text-xs text-fg-muted">{t(access === 'READ' ? 'apiKeys.readHint' : 'apiKeys.fullHint')}</p>
      </div>
      <div>
        <label htmlFor="api-key-expiry" className="mb-1.5 block text-sm font-medium">
          {t('apiKeys.expiry')}
        </label>
        <select id="api-key-expiry" className={selectClass} value={expiry} onChange={(e) => setExpiry(e.target.value)}>
          <option value="">{t('apiKeys.noExpiry')}</option>
          {API_KEY_EXPIRY_DAYS.map((d) => (
            <option key={d} value={d}>
              {t('apiKeys.days', { count: d })}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-text">
          {error}
        </p>
      )}
      <Button type="submit" block loading={create.isPending} disabled={!name.trim()}>
        {t('apiKeys.createSubmit')}
      </Button>
    </form>
  );
}
