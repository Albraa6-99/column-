const fs = require('fs');
let code = fs.readFileSync('src/components/BottomNav.tsx', 'utf8');

code = code.replace(
  'bg-[#1e2020]/90 backdrop-blur-2xl rounded-full border border-[#333535] shadow-2xl flex items-center justify-around py-3 px-6',
  'bg-[var(--color-surface-container)]/90 backdrop-blur-2xl rounded-full border border-[var(--color-surface-variant)] shadow-2xl flex items-center justify-around py-3 px-6'
);

code = code.replace(
  'isActive ? "text-[#6effc0] scale-110" : "text-[#bacbbf] hover:text-[#e2e2e2]"',
  'isActive ? "text-[var(--color-primary)] scale-110" : "text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]"'
);

fs.writeFileSync('src/components/BottomNav.tsx', code);
