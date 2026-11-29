import type { CalendarFeedDto } from '@hr/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Copy, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { useMode } from '../stores/meta';
import { toast } from '../stores/toast';
import { Button } from '../ui/Button';
import { Card, SectionTitle } from '../ui/Card';

const KEY = ['calendar-feed'];

/** Ajustes › Calendario: URL privada para ver los turnos y las ausencias en el calendario del móvil. */
export function CalendarFeedSettings() {
  const { t } = useTranslation();
  const demo = useMode() === 'demo';
  const qc = useQueryClient();
  const [confirmNew, setConfirmNew] = useState(false);
  const { data } = useQuery({ queryKey: KEY, queryFn: () => api<CalendarFeedDto>('/me/calendar'), enabled: !demo });
  const onError = (e: unknown) => toast.error(errorMessage(t, e));
  const enable = useMutation({
    mutationFn: () => api<CalendarFeedDto>('/me/calendar', { method: 'POST' }),
    onSuccess: (r) => {
      qc.setQueryData(KEY, r);
      setConfirmNew(false);
    },
    onError,
  });
  const disable = useMutation({
    mutationFn: () => api<void>('/me/calendar', { method: 'DELETE' }),
    onSuccess: () => qc.setQueryData(KEY, { url: null }),
    onError,
  });
  const url = data?.url ?? null;

  return (
    <section aria-labelledby="calendar-title">
      <SectionTitle id="calendar-title" className="mb-2.5">
        {t('calendarFeed.title')}
      </SectionTitle>
      <Card className="space-y-4 p-4 sm:p-5">
        <p className="text-sm text-fg-muted">{t('calendarFeed.intro')}</p>
        {demo ? (
          <p className="text-sm text-fg-muted">{t('calendarFeed.demo')}</p>
        ) : !url ? (
          <Button icon={<CalendarPlus className="size-4" />} loading={enable.isPending} onClick={() => enable.mutate()}>
            {t('calendarFeed.enable')}
          </Button>
        ) : (
          <div className="space-y-3">
            <label className="block text-sm font-medium" htmlFor="calendar-url">
              {t('calendarFeed.url')}
            </label>
            <input
              id="calendar-url"
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-control border border-border bg-surface-2 px-3 py-2 font-mono text-xs text-fg"
            />
            <p className="text-xs text-fg-muted">{t('calendarFeed.private')}</p>
            <div className="flex flex-wrap gap-2">
              <Button icon={<Copy className="size-4" />} onClick={() => void navigator.clipboard?.writeText(url).then(() => toast.success(t('calendarFeed.copied')))}>
                {t('calendarFeed.copy')}
              </Button>
              <a
                className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-semibold text-accent-text hover:underline"
                href={url.replace(/^https?:/, 'webcal:')}
              >
                <CalendarPlus className="size-4" />
                {t('calendarFeed.open')}
              </a>
            </div>
            {confirmNew ? (
              <div className="space-y-2 rounded-control bg-surface-2 p-3">
                <p className="text-sm">{t('calendarFeed.newWarning')}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="danger" loading={enable.isPending} onClick={() => enable.mutate()}>
                    {t('calendarFeed.newConfirm')}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirmNew(false)}>
                    {t('common.cancel')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" icon={<RefreshCw className="size-4" />} onClick={() => setConfirmNew(true)}>
                  {t('calendarFeed.new')}
                </Button>
                <Button variant="ghost" icon={<X className="size-4" />} loading={disable.isPending} onClick={() => disable.mutate()}>
                  {t('calendarFeed.disable')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
