const fs = require('fs');
let code = fs.readFileSync('src/views/HistoryView.tsx', 'utf8');

code = code.replace(
  'className="text-[#333535] mb-4"',
  'className="text-[var(--color-surface-variant)] mb-4"'
);

code = code.replace(
  'session.type === \'memorize\' ? "bg-[#e9c349]/10" : "bg-[#6effc0]/10"',
  'session.type === \'memorize\' ? "bg-[var(--color-secondary)]/10" : "bg-[var(--color-primary)]/10"'
);

code = code.replace(
  'session.evaluation === \'excellent\' ? "bg-[#6effc0]/20 text-[var(--color-primary)]" :',
  'session.evaluation === \'excellent\' ? "bg-[var(--color-primary)]/20 text-[var(--color-primary)]" :'
);

code = code.replace(
  'bg-[var(--color-primary-dim)] hover:bg-[#003824]',
  'bg-[var(--color-primary-dim)] hover:brightness-110'
);

fs.writeFileSync('src/views/HistoryView.tsx', code);
