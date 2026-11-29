import type { UnavailabilityDto } from '@hr/shared';
import { useMutation } from '@tanstack/react-query';
import { CalendarX2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { addDays, isoDate } from '../lib/dates';
import { errorMessage } from '../lib/errors';
import { queryClient } from '../lib/query';
import { toast } from '../stores/toast';
import { Button } from '../ui/Button';
import { Card, SectionTitle } from '../ui/Card';
import { Field } from '../ui/Field';
import { Sheet } from '../ui/Sheet';
import { useUnavailability } from './calendar';

/** "todo el día" o "16:00–20:00". */
export function useUnavailableLabel() {
  const { t } = useTranslation();
  return (u: UnavailabilityDto): string => (u.startTime ? `${u.startTime}–${u.endTime}` : t('availability.allDay'));
}

/** Mis días u horas en que no puedo trabajar (los próximos 60 días): marcarlos y quitarlos. */
export function MyAvailability() {
  const { t, i18n } = useTranslation();
  const label = useUnavailableLabel();
  const today = new Date();
  const { data } = useUnavailability(today, addDays(today, 60));
  const [open, setOpen] = useState(false);
  const remove = useMutation({
    mutationFn: (id: string) => api<void>(`/availability/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['availability'] }),
    onError: (e) => toast.error(errorMessage(t, e)),
  });
  const day = (d: string) => new Intl.DateTimeFormat(i18n.resolvedLanguage, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));

  return (
    <section aria-labelledby="availability-title">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <SectionTitle id="availability-title">{t('availability.title')}</SectionTitle>
        <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>
          {t('availability.add')}
        </Button>
      </div>
      <Card className="overflow-hidden">
        {(data ?? []).length === 0 ? (
          <p className="px-4 py-4 text-sm text-fg-muted">{t('availability.empty')}</p>
        ) : (
          <ul>
            {(data ?? []).map((u, i) => (
              <li key={u.id} className={`flex items-center gap-3 px-4 py-2.5 ${i > 0 ? 'edge-t' : ''}`}>
                <CalendarX2 className="size-5 shrink-0 text-fg-muted" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold first-letter:uppercase">{day(u.date)}</p>
                  <p className="text-fg-muted">
                    {label(u)}
                    {u.note && ` · ${u.note}`}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('availability.remove', { day: day(u.date) })}
                  icon={<Trash2 className="size-4" />}
                  loading={remove.isPending && remove.variables === u.id}
                  onClick={() => remove.mutate(u.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('availability.addTitle')} description={t('availability.addHint')}>
        {open && <AvailabilityForm onDone={() => setOpen(false)} />}
      </Sheet>
    </section>
  );
}

function AvailabilityForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const [date, setDate] = useState(() => isoDate(addDays(new Date(), 1)));
  const [allDay, setAllDay] = useState(true);
  const [from, setFrom] = useState('16:00');
  const [to, setTo] = useState('20:00');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const save = useMutation({
    mutationFn: () => api<UnavailabilityDto>('/availability', { method: 'POST', body: { date, ...(allDay ? {} : { startTime: from, endTime: to }), ...(note.trim() ? { note: note.trim() } : {}) } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['availability'] });
      toast.success(t('availability.saved'));
      onDone();
    },
    onError: (e) => setError(errorMessage(t, e)),
  });
  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        save.mutate();
      }}
    >
      <Field type="date" label={t('availability.date')} value={date} onChange={(e) => setDate(e.target.value)} />
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-4" />
        {t('availability.allDay')}
      </label>
      {!allDay && (
        <div className="grid grid-cols-2 gap-3">
          <Field type="time" label={t('availability.from')} value={from} onChange={(e) => setFrom(e.target.value)} />
          <Field type="time" label={t('availability.to')} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      )}
      <Field label={t('availability.note')} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-text">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={save.isPending}>
        {t('availability.save')}
      </Button>
    </form>
  );
}
