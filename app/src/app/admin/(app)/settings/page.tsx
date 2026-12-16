'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// On a laptop the settings open on General with the menu at the side. On a phone this page is the menu itself.
export default function SettingsIndex() {
  const router = useRouter();
  useEffect(() => { if (window.matchMedia('(min-width: 1024px)').matches) router.replace('/admin/settings/general'); }, [router]);
  return <span data-settings-index hidden />;
}
