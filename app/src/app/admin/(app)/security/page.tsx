import { requireAdmin } from '@/lib/auth';
import { PageHeader } from '@/components/ui';
import { TwoFactorPanel } from '@/components/TwoFactorPanel';
import { newSecret, otpauthUrl, qrDataUrl, seal } from '@/lib/totp';
import { brandForCompany } from '@/lib/brand';
import { enableTwoFactorAction, disableTwoFactorAction, newBackupCodesAction } from './actions';

export const metadata = { title: 'Login security' };
export const dynamic = 'force-dynamic';

export default async function Security() {
  const { user, company } = await requireAdmin();
  const tf = user.twoFactor;
  const secret = tf ? undefined : newSecret();
  const brand = await brandForCompany(company);
  return (
    <>
      <PageHeader title="Login security" sub={`Two-step login for ${user.email}. Each team member turns it on for their own account.`} />
      <div className="max-w-3xl">
        <TwoFactorPanel enabled={!!tf} enabledAt={tf?.enabledAt} backupLeft={tf?.backup.length}
          secret={secret} sealed={secret ? seal(secret) : undefined} qr={secret ? await qrDataUrl(otpauthUrl(secret, user.email, brand.name)) : undefined}
          enable={enableTwoFactorAction} disable={disableTwoFactorAction} regen={newBackupCodesAction} />
      </div>
    </>
  );
}
