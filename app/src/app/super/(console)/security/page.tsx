import { requireSuper } from '@/lib/super';
import { PageHeader } from '@/components/ui';
import { TwoFactorPanel } from '@/components/TwoFactorPanel';
import { newSecret, otpauthUrl, qrDataUrl, seal } from '@/lib/totp';
import { enableTwoFactorAction, disableTwoFactorAction, newBackupCodesAction } from './actions';

export const metadata = { title: 'Login security' };
export const dynamic = 'force-dynamic';

export default async function SuperSecurity() {
  const sa = await requireSuper();
  const tf = sa.twoFactor;
  const secret = tf ? undefined : newSecret();
  return (
    <>
      <PageHeader title="Login security" sub={`Two-step login for ${sa.email}. Strongly recommended for platform admins, who can open every company.`} />
      <div className="max-w-3xl">
        <TwoFactorPanel enabled={!!tf} enabledAt={tf?.enabledAt} backupLeft={tf?.backup.length}
          secret={secret} sealed={secret ? seal(secret) : undefined} qr={secret ? await qrDataUrl(otpauthUrl(secret, sa.email, 'Cleaning Digital admin')) : undefined}
          enable={enableTwoFactorAction} disable={disableTwoFactorAction} regen={newBackupCodesAction} />
      </div>
    </>
  );
}
