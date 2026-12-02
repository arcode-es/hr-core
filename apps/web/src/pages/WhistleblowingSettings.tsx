import type { MemberDto, WhistleblowingSettingsDto } from '@hr/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { queryClient } from '../lib/query';
import { useSession } from '../stores/session';
import { toast } from '../stores/toast';
import { Button } from '../ui/Button';
import { Card, SectionTitle } from '../ui/Card';
import { Switch } from '../ui/Switch';

/** Empresa › Canal de denuncias: activarlo, designar a las personas responsables y el texto propio. */
export function WhistleblowingSettings() {
  const { t } = useTranslation();
  const workspaceId = useSession((s) => s.workspaceId);
  const reload = useSession((s) => s.reload);
  const settings = useQuery({ queryKey: ['whistleblowing-settings', workspaceId], queryFn: () => api<WhistleblowingSettingsDto>('/whistleblowing/settings') });
  const members = useQuery({ queryKey: ['members', workspaceId], queryFn: () => api<MemberDto[]>('/members') });
  const [enabled, setEnabled] = useState(false);
  const [managers, setManagers] = useState<string[]>([]);
  const [info, setInfo] = useState('');
  const [error, setError] = useState<string | undefined>();
  useEffect(() => {
    if (!settings.data) return;
    setEnabled(settings.data.enabled);
    setManagers(settings.data.managers.map((m) => m.id));
    setInfo(settings.data.info);
  }, [settings.data]);
  const save = useMutation({
    mutationFn: () => api<WhistleblowingSettingsDto>('/whistleblowing/settings', { method: 'PUT', body: { enabled, managerIds: managers, info } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['whistleblowing-settings'] });
      void reload();
      toast.success(t('common.saved'));
    },
    onError: (e) => setError(errorMessage(t, e)),
  });
  const url = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/canal/${workspaceId}`;
  const people = (members.data ?? []).filter((m) => m.active && m.role !== 'INSPECTOR');

  return (
    <section aria-labelledby="company-whistle">
      <SectionTitle id="company-whistle" className="mb-2.5">
        {t('whistle.settingsTitle')}
      </SectionTitle>
      <Card className="space-y-4 p-4 sm:p-5">
        <p className="text-sm text-fg-muted">{t('whistle.settingsDesc')}</p>
        <Switch checked={enabled} onChange={setEnabled} label={t('whistle.enable')} hint={t('whistle.enableHint')} />
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">{t('whistle.managers')}</legend>
          <p className="text-xs text-fg-muted">{t('whistle.managersHint')}</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {people.map((m) => (
              <label key={m.userId} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={managers.includes(m.userId)}
                  onChange={(e) => setManagers(e.target.checked ? [...managers, m.userId] : managers.filter((id) => id !== m.userId))}
                />
                {m.fullName}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="whistle-info" className="mb-1.5 block text-sm font-medium">
            {t('whistle.info')}
          </label>
          <textarea
            id="whistle-info"
            rows={3}
            maxLength={2000}
            value={info}
            onChange={(e) => setInfo(e.target.value)}
            className="edge w-full rounded-control bg-surface px-3 py-2.5 text-base focus:border-accent focus:ring-3 focus:ring-accent/20 focus:outline-none"
          />
          <p className="mt-1 text-xs text-fg-muted">{t('whistle.infoHint')}</p>
        </div>
        {settings.data?.enabled && (
          <div className="space-y-1.5 rounded-2xl bg-surface-2 p-3 text-sm">
            <p className="font-medium">{t('whistle.publicLink')}</p>
            <p className="font-mono text-xs break-all">{url}</p>
            <Button size="sm" variant="secondary" icon={<Copy className="size-4" />} onClick={() => void navigator.clipboard?.writeText(url).then(() => toast.success(t('channel.copied')))}>
              {t('channel.copy')}
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-danger-text">
            {error}
          </p>
        )}
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          {t('whistle.save')}
        </Button>
      </Card>
    </section>
  );
}
