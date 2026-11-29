import type { MfaEnabledDto, MfaSetupDto } from '@hr/shared';
import { useMutation } from '@tanstack/react-query';
import { Copy, Download, KeyRound, ShieldCheck, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { useMode } from '../stores/meta';
import { useSession } from '../stores/session';
import { toast } from '../stores/toast';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, SectionTitle } from '../ui/Card';
import { Field } from '../ui/Field';
import { WorkspaceSwitcher } from '../app/WorkspaceSwitcher';
import { AuthLayout } from './AuthLayout';

/** Descarga los códigos de recuperación como texto, para guardarlos fuera del móvil. */
function downloadCodes(codes: string[], title: string): void {
  const blob = new Blob([`${title}\n\n${codes.join('\n')}\n`], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: 'codigos-recuperacion.txt' });
  a.click();
  URL.revokeObjectURL(url);
}

/** Los 10 códigos de recuperación, que solo se ven una vez. */
function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-success-text">{t('mfa.enabledNow')}</p>
      <p className="text-sm text-fg-muted">{t('mfa.recoveryHint')}</p>
      <ul aria-label={t('mfa.recoveryTitle')} className="grid grid-cols-2 gap-2 rounded-control bg-surface-2 p-3 font-mono text-sm">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="grid gap-2 sm:grid-cols-3">
        <Button
          variant="secondary"
          icon={<Copy className="size-4" />}
          onClick={() => void navigator.clipboard?.writeText(codes.join('\n')).then(() => toast.success(t('mfa.copied')))}
        >
          {t('mfa.copy')}
        </Button>
        <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => downloadCodes(codes, t('mfa.recoveryTitle'))}>
          {t('mfa.download')}
        </Button>
        <Button onClick={onDone}>{t('mfa.saved')}</Button>
      </div>
    </div>
  );
}

/** Configurar el doble factor: QR (o clave para escribirla), código de confirmación y códigos de recuperación. */
export function MfaSetupFlow({ onEnabled }: { onEnabled: () => void }) {
  const { t } = useTranslation();
  const [setup, setSetup] = useState<MfaSetupDto | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [codes, setCodes] = useState<string[] | null>(null);
  const start = useMutation({
    mutationFn: () => api<MfaSetupDto>('/auth/mfa/setup', { method: 'POST' }),
    onSuccess: setSetup,
    onError: (e) => toast.error(errorMessage(t, e)),
  });
  const enable = useMutation({
    mutationFn: () => api<MfaEnabledDto>('/auth/mfa/enable', { method: 'POST', body: { code } }),
    onSuccess: (r) => setCodes(r.recoveryCodes),
    onError: (e) => setError(errorMessage(t, e)),
  });

  if (codes) return <RecoveryCodes codes={codes} onDone={onEnabled} />;
  if (!setup) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-fg-muted">{t('mfa.intro')}</p>
        <Button icon={<ShieldCheck className="size-4" />} loading={start.isPending} onClick={() => start.mutate()}>
          {t('mfa.start')}
        </Button>
      </div>
    );
  }
  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        enable.mutate();
      }}
    >
      <p className="text-sm text-fg-muted">{t('mfa.scan')}</p>
      <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(setup.qrSvg)}`} alt={t('mfa.qrAlt')} width={180} height={180} className="rounded-control bg-white p-2" />
      <p className="text-sm text-fg-muted">
        {t('mfa.manual')} <code className="font-mono text-sm break-all text-fg" data-testid="mfa-secret">{setup.secret}</code>
      </p>
      <Field
        label={t('mfa.code')}
        inputMode="numeric"
        autoComplete="one-time-code"
        icon={<KeyRound />}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        error={error}
      />
      <Button type="submit" loading={enable.isPending}>
        {t('mfa.enable')}
      </Button>
    </form>
  );
}

/** Ajustes › Seguridad: estado del doble factor, activarlo o desactivarlo. */
export function SecuritySettings() {
  const { t } = useTranslation();
  const demo = useMode() === 'demo';
  const user = useSession((s) => s.user);
  const reload = useSession((s) => s.reload);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [disabling, setDisabling] = useState(false);
  const disable = useMutation({
    mutationFn: () => api<void>('/auth/mfa/disable', { method: 'POST', body: { code } }),
    onSuccess: async () => {
      setDisabling(false);
      setCode('');
      await reload();
      toast.success(t('mfa.disabledDone'));
    },
    onError: (e) => setError(errorMessage(t, e)),
  });

  return (
    <section aria-labelledby="security-title">
      <SectionTitle id="security-title" className="mb-2.5">
        {t('mfa.title')}
      </SectionTitle>
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium">{t('mfa.name')}</p>
          <Badge tone={user?.mfaEnabled ? 'success' : 'neutral'}>{user?.mfaEnabled ? t('mfa.on') : t('mfa.off')}</Badge>
        </div>
        {demo ? (
          <p className="text-sm text-fg-muted">{t('mfa.demo')}</p>
        ) : user?.mfaEnabled ? (
          disabling ? (
            <form
              className="space-y-3"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                setError(undefined);
                disable.mutate();
              }}
            >
              <Field label={t('mfa.codeOrRecovery')} autoComplete="one-time-code" icon={<KeyRound />} value={code} onChange={(e) => setCode(e.target.value)} error={error} />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="danger" loading={disable.isPending}>
                  {t('mfa.disable')}
                </Button>
                <Button variant="ghost" onClick={() => setDisabling(false)}>
                  {t('common.cancel')}
                </Button>
              </div>
            </form>
          ) : (
            <Button variant="ghost" icon={<ShieldOff className="size-4" />} onClick={() => setDisabling(true)}>
              {t('mfa.disable')}
            </Button>
          )
        ) : (
          <MfaSetupFlow onEnabled={() => void reload()} />
        )}
      </Card>
    </section>
  );
}

/** Pantalla obligatoria: la empresa exige el doble factor y aún no está configurado. */
export function MfaSetupPage() {
  const { t } = useTranslation();
  const reload = useSession((s) => s.reload);
  const logout = useSession((s) => s.logout);
  const others = useSession((s) => s.workspaces.length > 1);
  return (
    <AuthLayout
      title={t('mfa.requiredTitle')}
      subtitle={t('mfa.requiredSubtitle')}
      footer={
        <button type="button" className="font-semibold text-accent-text hover:underline" onClick={() => void logout()}>
          {t('settings.logout')}
        </button>
      }
    >
      <MfaSetupFlow onEnabled={() => void reload()} />
      {others && (
        <div className="mt-6 space-y-2 border-t border-border pt-4">
          <p className="text-sm text-fg-muted">{t('mfa.otherWorkspace')}</p>
          <WorkspaceSwitcher />
        </div>
      )}
    </AuthLayout>
  );
}
