const BASE_ATTRS =
  'width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="icon"';

export const ICONS = {
  sun: `<svg ${BASE_ATTRS}><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  moon: `<svg ${BASE_ATTRS}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  play: `<svg ${BASE_ATTRS}><polygon points="6 3 20 12 6 21 6 3"/></svg>`,
  square: `<svg ${BASE_ATTRS}><rect width="14" height="14" x="5" y="5" rx="2"/></svg>`,
  rotateCcw: `<svg ${BASE_ATTRS}><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`,
  chevronLeft: `<svg ${BASE_ATTRS}><path d="m15 18-6-6 6-6"/></svg>`,
  chevronRight: `<svg ${BASE_ATTRS}><path d="m9 18 6-6-6-6"/></svg>`,
  alertCircle: `<svg ${BASE_ATTRS}><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>`
};
