const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

code = code.replace(
  /\$\{layout === 'book' \? '/g,
  "${(layout === 'book' || layout === 'classic') ? '"
);

// Apply classic styles
code = code.replace(
  /className=\{`flex flex-col gap-8 text-center ui-panel p-6 md:p-12 \$\{\(layout === 'book' \|\| layout === 'classic'\) \? 'portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8' : 'w-full mb-8'\}`\}/g,
  "className={`flex flex-col gap-8 text-center ui-panel p-6 md:p-12 ${(layout === 'book' || layout === 'classic') ? 'portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8' : 'w-full mb-8'} ${layout === 'classic' ? '!bg-[#fdfaf1] dark:!bg-[#1e1c18] !text-black dark:!text-[#e5dfc5] border-[#d8c385] border-4 border-double shadow-2xl' : ''}`}"
);

fs.writeFileSync('src/views/Mushaf.tsx', code);
