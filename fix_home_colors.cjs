const fs = require('fs');
let code = fs.readFileSync('src/views/Home.tsx', 'utf8');

code = code.replace(
  'bg-[#6effc0]/10 flex items-center justify-center text-[var(--color-primary)] font-bold',
  'bg-[var(--color-primary)]/10 flex items-center justify-center text-[var(--color-primary)] font-bold'
);

code = code.replace(
  'className="text-[#333535] group-hover:text-[var(--color-primary)] transition-colors"',
  'className="text-[var(--color-surface-variant)] group-hover:text-[var(--color-primary)] transition-colors"'
);

fs.writeFileSync('src/views/Home.tsx', code);
