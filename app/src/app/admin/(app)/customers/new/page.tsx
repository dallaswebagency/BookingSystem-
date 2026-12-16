import { requireAdmin } from '@/lib/auth';
import { PageHeader, Flash } from '@/components/ui';
import { PersonFields } from '@/components/PersonForm';
import { one, type SP } from '@/lib/params';
import { createPersonAction } from '../../people-actions';

export const metadata = { title: 'Add customer' };

export default async function NewCustomer({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const sp = await searchParams;
  return (
    <>
      <Flash error={one(sp.error) || undefined} />
      <PageHeader title="Add customer" sub="Customers are also created automatically when they book online or you book for them." />
      <form action={createPersonAction} className="card max-w-3xl space-y-4 p-5">
        <input type="hidden" name="role" value="customer" />
        <PersonFields />
        <label className="block"><span className="label">Private note (office only)</span><textarea name="note" rows={2} className="input" /></label>
        <label className="flex items-center gap-2"><input type="checkbox" name="invite" defaultChecked /> Email them a link to set up their account</label>
        <button className="btn-primary">Add customer</button>
      </form>
    </>
  );
}
