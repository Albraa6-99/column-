const fs = require('fs');
let code = fs.readFileSync('src/views/Home.tsx', 'utf8');

code = code.replace(
  'className="flex items-center justify-between p-5 bg-[var(--color-surface-container)] rounded-[20px] border border-[var(--color-surface-variant)]/50 hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-surface-container)] transition-all group"',
  'className="flex items-center justify-between p-5 ui-panel hover:border-[var(--color-primary)]/50 transition-all group"'
);

// Search input
code = code.replace(
  'className="w-full bg-[var(--color-surface-container)] border border-[var(--color-surface-variant)] rounded-xl px-4 py-4 text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] transition-colors"',
  'className="w-full ui-panel px-4 py-4 text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] transition-colors"'
);

// Settings modal/panel
code = code.replace(
  'className="mb-8 p-6 bg-[var(--color-surface-container)] border border-[var(--color-primary)]/20 rounded-2xl flex flex-col gap-4"',
  'className="mb-8 p-6 ui-panel flex flex-col gap-4"'
);

fs.writeFileSync('src/views/Home.tsx', code);
