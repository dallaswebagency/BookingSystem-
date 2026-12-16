import { requireAdmin } from '@/lib/auth';
import { PageHeader, Flash } from '@/components/ui';
import { PersonFields } from '@/components/PersonForm';
import { one, type SP } from '@/lib/params';
import { createPersonAction } from '../../people-actions';

export const metadata = { title: 'Add provider' };

export default async function NewProvider({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const sp = await searchParams;
  return (
    <>
      <Flash error={one(sp.error) || undefined} />
      <PageHeader title="Add provider" sub="They start with Monday to Saturday, 8 AM to 5 PM, all services and areas, and your default pay. Change any of it on their profile." />
      <form action={createPersonAction} className="card max-w-3xl space-y-4 p-5">
        <input type="hidden" name="role" value="provider" />
        <PersonFields />
        <label className="block max-w-xs"><span className="label">Type</span><select name="category" className="input"><option value="contractor">Contractor</option><option value="employee">Employee</option></select></label>
        <label className="block"><span className="label">Note (office only)</span><textarea name="note" rows={2} className="input" /></label>
        <label className="flex items-center gap-2"><input type="checkbox" name="invite" defaultChecked /> Email them a link to set up their provider account</label>
        <button className="btn-primary">Add provider</button>
      </form>
    </>
  );
}
