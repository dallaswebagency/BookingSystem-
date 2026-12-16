import type { User } from '@/db/schema';

/** Name, contact and address fields shared by customer, provider and staff forms. */
export function PersonFields({ u, address = true }: { u?: Partial<User>; address?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label><span className="label">First name</span><input name="firstName" defaultValue={u?.firstName} required className="input" /></label>
      <label><span className="label">Last name</span><input name="lastName" defaultValue={u?.lastName} className="input" /></label>
      <label><span className="label">Email</span><input name="email" type="email" defaultValue={u?.email} required className="input" /></label>
      <label><span className="label">Phone</span><input name="phone" defaultValue={u?.phone} className="input" /></label>
      {address && <>
        <label className="sm:col-span-2"><span className="label">Street address</span><input name="line1" defaultValue={u?.address?.line1} className="input" /></label>
        <label><span className="label">Unit</span><input name="unit" defaultValue={u?.address?.unit} className="input" /></label>
        <label><span className="label">City</span><input name="city" defaultValue={u?.address?.city} className="input" /></label>
        <label><span className="label">Postal / zip code</span><input name="postalCode" defaultValue={u?.address?.postalCode} className="input" /></label>
      </>}
    </div>
  );
}
