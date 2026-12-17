'use client';
import { useEffect, useState } from 'react';

/** Fills in the browser's time zone so new owners don't have to pick one. They can change it in Settings. */
export function TimeZoneField() {
  const [tz, setTz] = useState('');
  useEffect(() => { try { setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || ''); } catch { /* keep default */ } }, []);
  return <input type="hidden" name="timezone" value={tz} />;
}
