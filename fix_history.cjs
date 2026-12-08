const fs = require('fs');
let code = fs.readFileSync('src/views/HistoryView.tsx', 'utf8');

code = code.replace(
  'className="bg-[var(--color-surface-container)] rounded-[24px] border border-[var(--color-surface-variant)] p-6"',
  'className="ui-panel p-6"'
);

fs.writeFileSync('src/views/HistoryView.tsx', code);
