const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

code = code.replace(/className="flex flex-col gap-8 text-center bg-\[var\(--color-surface-container\)\] p-6 md:p-12 rounded-\[24px\] shadow-2xl border border-\[var\(--color-surface-variant\)\]\/30 portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8"/, 
"className={`flex flex-col gap-8 text-center ui-panel p-6 md:p-12 ${layout === 'book' ? 'portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8' : 'w-full mb-8'}`}");

// Replace any remaining ui-panel without template literals
code = code.replace(/className="flex flex-col gap-8 text-center ui-panel p-6 md:p-12 portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8"/, 
"className={`flex flex-col gap-8 text-center ui-panel p-6 md:p-12 ${layout === 'book' ? 'portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8' : 'w-full mb-8'}`}");

fs.writeFileSync('src/views/Mushaf.tsx', code);
