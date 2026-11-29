import type { ShiftDto, ShiftSwapDto, ShiftSwapList, SwapCandidate } from '@hr/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Check, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { errorMessage } from '../lib/errors';
import { formatTime } from '../lib/format';
import { queryClient } from '../lib/query';
import { useSession } from '../stores/session';
import { toast } from '../stores/toast';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, SectionTitle } from '../ui/Card';
import { Sheet } from '../ui/Sheet';
import { Spinner } from '../ui/Spinner';

const refresh = (): void => {
  for (const key of ['shift-swaps', 'shifts', 'hours']) void queryClient.invalidateQueries({ queryKey: [key] });
};

export function useSwaps() {
  const workspaceId = useSession((s) => s.workspaceId);
  return useQuery({ queryKey: ['shift-swaps', workspaceId], queryFn: () => api<ShiftSwapList>('/shift-swaps') });
}

/** "mar 3 dic · 07:00–15:00" */
function ShiftLabel({ shift }: { shift: ShiftDto }) {
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  const day = new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(shift.plannedStart));
  return (
    <span className="tabular-nums">
      {day} · {formatTime(shift.plannedStart, lang)}–{formatTime(shift.plannedEnd, lang)}
    </span>
  );
}

const STATUS_TONE: Record<ShiftSwapDto['status'], 'warning' | 'success' | 'danger' | 'neutral'> = {
  PENDING_PEER: 'warning',
  PENDING_APPROVAL: 'warning',
  APPROVED: 'success',
  DECLINED: 'danger',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
  VOIDED: 'neutral',
};

/** Qué se cambia: «Tu turno del … por el de Luis del …» o «Ana te cede su turno del …». */
function SwapSummary({ swap, me }: { swap: ShiftSwapDto; me: string }) {
  const { t } = useTranslation();
  const mine = swap.requester.id === me;
  const other = mine ? swap.peer : swap.requester;
  return (
    <div className="min-w-0 flex-1 text-sm">
      <p className="font-semibold">{t(mine ? 'swaps.withPeer' : 'swaps.fromPeer', { name: other.fullName })}</p>
      <p className="mt-0.5 text-fg-muted">
        {t(swap.peerShift ? 'swaps.gives' : 'swaps.givesAway', { name: swap.requester.id === me ? t('swaps.you') : swap.requester.fullName })} <ShiftLabel shift={swap.shift} />
      </p>
      {swap.peerShift && (
        <p className="text-fg-muted">
          {t('swaps.receives')} <ShiftLabel shift={swap.peerShift} />
        </p>
      )}
      {swap.note && <p className="mt-0.5 text-xs text-fg-subtle">«{swap.note}»</p>}
      {swap.reason && <p className="mt-0.5 text-xs text-fg-subtle">{t('swaps.reason', { reason: swap.reason })}</p>}
    </div>
  );
}

/** Mis cambios de turno: los que me proponen (aceptar o no) y los que he propuesto (retirar). */
export function MySwaps() {
  const { t } = useTranslation();
  const me = useSession((s) => s.user)!.id;
  const { data } = useSwaps();
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'accept' | 'decline' | 'cancel' }) => api<ShiftSwapDto>(`/shift-swaps/${id}/${action}`, { method: 'POST' }),
    onSuccess: (s) => {
      refresh();
      toast.success(t(`swaps.done.${s.status}`));
    },
    onError: (e) => {
      refresh();
      toast.error(errorMessage(t, e));
    },
  });
  const list = data?.mine ?? [];
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="swaps-title">
      <SectionTitle id="swaps-title" className="mb-2.5">
        {t('swaps.title')}
      </SectionTitle>
      <Card className="overflow-hidden">
        <ul>
          {list.map((s, i) => {
            const incoming = s.peer.id === me && s.status === 'PENDING_PEER';
            const cancellable = s.requester.id === me && (s.status === 'PENDING_PEER' || s.status === 'PENDING_APPROVAL');
            const busy = act.isPending && act.variables?.id === s.id;
            return (
              <li key={s.id} className={cn('flex flex-wrap items-start gap-3 px-4 py-3.5', i > 0 && 'edge-t')}>
                <ArrowLeftRight className="mt-0.5 size-5 shrink-0 text-fg-muted" />
                <SwapSummary swap={s} me={me} />
                <div className="flex flex-wrap items-center gap-2 max-sm:basis-full max-sm:pl-8">
                  <Badge tone={STATUS_TONE[s.status]}>{t(`swaps.status.${s.status}`)}</Badge>
                  {incoming && (
                    <>
                      <Button size="sm" icon={<Check className="size-4" />} loading={busy && act.variables?.action === 'accept'} onClick={() => act.mutate({ id: s.id, action: 'accept' })}>
                        {t('swaps.accept')}
                      </Button>
                      <Button size="sm" variant="ghost" icon={<X className="size-4" />} loading={busy && act.variables?.action === 'decline'} onClick={() => act.mutate({ id: s.id, action: 'decline' })}>
                        {t('swaps.decline')}
                      </Button>
                    </>
                  )}
                  {cancellable && (
                    <Button size="sm" variant="ghost" loading={busy} onClick={() => act.mutate({ id: s.id, action: 'cancel' })}>
                      {t('swaps.cancel')}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}

/** Cambios que esperan la aprobación de quien supervisa, encima del cuadrante. */
export function SwapApprovals() {
  const { t } = useTranslation();
  const { data } = useSwaps();
  const review = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVE' | 'REJECT' }) => api<ShiftSwapDto>(`/shift-swaps/${id}/review`, { method: 'POST', body: { decision } }),
    onSuccess: (s) => {
      refresh();
      toast.success(t(`swaps.done.${s.status}`));
    },
    onError: (e) => {
      refresh();
      toast.error(errorMessage(t, e));
    },
  });
  const list = data?.toApprove ?? [];
  if (list.length === 0) return null;
  return (
    <Card className="overflow-hidden">
      <p className="edge-b px-4 py-2.5 text-sm font-semibold">{t('swaps.toApprove', { count: list.length })}</p>
      <ul>
        {list.map((s, i) => (
          <li key={s.id} className={cn('flex flex-wrap items-start gap-3 px-4 py-3', i > 0 && 'edge-t')}>
            <ArrowLeftRight className="mt-0.5 size-5 shrink-0 text-fg-muted" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">{t('swaps.between', { a: s.requester.fullName, b: s.peer.fullName })}</p>
              <p className="text-fg-muted">
                {s.requester.fullName}: <ShiftLabel shift={s.shift} /> → {s.peer.fullName}
              </p>
              {s.peerShift && (
                <p className="text-fg-muted">
                  {s.peer.fullName}: <ShiftLabel shift={s.peerShift} /> → {s.requester.fullName}
                </p>
              )}
              {s.note && <p className="mt-0.5 text-xs text-fg-subtle">«{s.note}»</p>}
            </div>
            <div className="flex gap-2 max-sm:basis-full max-sm:pl-8">
              <Button size="sm" icon={<Check className="size-4" />} loading={review.isPending && review.variables?.id === s.id && review.variables.decision === 'APPROVE'} onClick={() => review.mutate({ id: s.id, decision: 'APPROVE' })}>
                {t('swaps.approve')}
              </Button>
              <Button size="sm" variant="ghost" icon={<X className="size-4" />} loading={review.isPending && review.variables?.id === s.id && review.variables.decision === 'REJECT'} onClick={() => review.mutate({ id: s.id, decision: 'REJECT' })}>
                {t('swaps.reject')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Proponer un cambio de un turno mío: elegir compañero y, si se quiere, uno de sus turnos a cambio. */
export function SwapSheet({ shift, onClose }: { shift: ShiftDto | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet open={!!shift} onClose={onClose} title={t('swaps.proposeTitle')} description={t('swaps.proposeHint')} className="sm:max-w-lg">
      {shift && <SwapForm key={shift.id} shift={shift} onClose={onClose} />}
    </Sheet>
  );
}

function SwapForm({ shift, onClose }: { shift: ShiftDto; onClose: () => void }) {
  const { t } = useTranslation();
  const [peerId, setPeerId] = useState('');
  const [peerShiftId, setPeerShiftId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const candidates = useQuery({ queryKey: ['swap-candidates', shift.id], queryFn: () => api<SwapCandidate[]>(`/shift-swaps/candidates?shiftId=${shift.id}`) });
  const peer = candidates.data?.find((c) => c.person.id === peerId);
  const send = useMutation({
    mutationFn: () => api<ShiftSwapDto>('/shift-swaps', { method: 'POST', body: { shiftId: shift.id, peerId, ...(peerShiftId ? { peerShiftId } : {}), ...(note.trim() ? { note: note.trim() } : {}) } }),
    onSuccess: () => {
      refresh();
      toast.success(t('swaps.sent'));
      onClose();
    },
    onError: (e) => setError(errorMessage(t, e)),
  });
  const select = 'edge h-12 w-full rounded-control bg-surface px-3 text-base focus:border-accent focus:ring-3 focus:ring-accent/20 focus:outline-none';

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        send.mutate();
      }}
    >
      <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm">
        {t('swaps.yourShift')} <strong><ShiftLabel shift={shift} /></strong>
      </p>
      {candidates.isPending ? (
        <div className="flex justify-center py-6 text-fg-subtle">
          <Spinner className="size-5" />
        </div>
      ) : (
        <>
          <div>
            <label htmlFor="swap-peer" className="mb-1.5 block text-sm font-medium">
              {t('swaps.peer')}
            </label>
            <select
              id="swap-peer"
              value={peerId}
              onChange={(e) => {
                setPeerId(e.target.value);
                setPeerShiftId('');
              }}
              className={select}
            >
              <option value="">{t('swaps.choosePeer')}</option>
              {(candidates.data ?? []).map((c) => (
                <option key={c.person.id} value={c.person.id}>
                  {c.person.fullName}
                  {c.free ? '' : ` · ${t('swaps.busy')}`}
                </option>
              ))}
            </select>
          </div>
          {peer && (
            <div>
              <label htmlFor="swap-what" className="mb-1.5 block text-sm font-medium">
                {t('swaps.what')}
              </label>
              <select id="swap-what" value={peerShiftId} onChange={(e) => setPeerShiftId(e.target.value)} className={select}>
                <option value="" disabled={!peer.free}>
                  {peer.free ? t('swaps.giveAway') : t('swaps.giveAwayBusy')}
                </option>
                {peer.shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t('swaps.exchangeFor')} {new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(s.plannedStart))}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="swap-note" className="mb-1.5 block text-sm font-medium">
              {t('swaps.note')}
            </label>
            <input id="swap-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className={select} />
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-text">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={!peerId || (!peerShiftId && !peer?.free)} loading={send.isPending}>
        {t('swaps.send')}
      </Button>
    </form>
  );
}
