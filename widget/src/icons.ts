// 24px line icons, drawn for this widget. Stroke uses currentColor so they follow the brand colour.
const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons: Record<string, string> = {
  fridge: svg('<rect x="6" y="2.5" width="12" height="19" rx="2"/><path d="M6 10h12M9 6v2M9 13v3"/>'),
  oven: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M3.5 8h17"/><rect x="7" y="11" width="10" height="6" rx="1"/><path d="M7 5.8h.01M10 5.8h.01M13 5.8h.01"/>'),
  cabinets: svg('<rect x="3.5" y="4" width="17" height="16" rx="1.5"/><path d="M12 4v16M3.5 12h17M9.5 8v1.5M14.5 8v1.5M9.5 15v1.5M14.5 15v1.5"/>'),
  windows: svg('<rect x="4" y="3.5" width="16" height="17" rx="1.5"/><path d="M12 3.5v17M4 12h16"/><path d="M7 7l2-2M14.5 7.5l2.5-2.5"/>'),
  baseboards: svg('<path d="M3 4v13h18"/><path d="M3 17h18v3H3z"/><path d="M14 8l3 3M17 6l1.5 1.5"/>'),
  blinds: svg('<path d="M4 3.5h16M5 6.5h14M5 9.5h14M5 12.5h14M5 15.5h14M12 3.5v15"/><circle cx="12" cy="19.5" r="1"/>'),
  laundry: svg('<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M4 6.5h16M7 4.5h.01M10 4.5h.01"/><circle cx="12" cy="14" r="4.5"/><path d="M9.5 14.5c1-1 2-1 3 0s2 1 3 0"/>'),
  dishes: svg('<circle cx="10" cy="13" r="7"/><circle cx="10" cy="13" r="3.5"/><path d="M19 4v16M21 4v5a2 2 0 0 1-2 2"/>'),
  walls: svg('<path d="M3 4h18v16H3z"/><path d="M3 9h18M3 14.5h18M9 4v5M15 9v5.5M9 14.5V20"/><path d="M17 17.5l1.5-1.5"/>'),
  sparkle: svg('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>'),
  check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  chevL: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  arrowR: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  shield: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  cal: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  done: '<svg viewBox="0 0 48 48" width="56" height="56" fill="none" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="currentColor" opacity=".14"/><circle cx="24" cy="24" r="16" fill="currentColor"/><path d="M16.5 24.5l5 5 10-11" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

export const icon = (name?: string) => icons[name ?? ''] ?? icons.sparkle;
