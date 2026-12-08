const fs = require('fs');
let code = fs.readFileSync('src/components/BottomNav.tsx', 'utf8');

code = code.replace(/className="fixed bottom-0 left-0 right-0 h-20 bg-\[var\(--color-surface-container\)\] border-t border-\[var\(--color-surface-variant\)\] flex items-center justify-around px-4 z-40"/, 
'className="fixed bottom-0 left-0 right-0 h-20 ui-panel !rounded-t-[var(--radius-container)] !rounded-b-none !border-b-0 flex items-center justify-around px-4 z-40"');

fs.writeFileSync('src/components/BottomNav.tsx', code);
