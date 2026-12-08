const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

code = code.replace(
  'className="pt-40 pb-48 px-4 md:px-8 w-full max-w-4xl mx-auto flex-1 portrait:flex portrait:flex-row-reverse portrait:overflow-x-auto portrait:snap-x portrait:snap-mandatory portrait:hide-scrollbar portrait:gap-8 landscape:overflow-y-auto landscape:block"',
  "className={`pt-40 pb-48 px-4 md:px-8 w-full max-w-4xl mx-auto flex-1 ${layout === 'book' ? 'portrait:flex portrait:flex-row-reverse portrait:overflow-x-auto portrait:snap-x portrait:snap-mandatory portrait:hide-scrollbar portrait:gap-8 landscape:overflow-y-auto landscape:block' : 'overflow-y-auto block'}`}"
);

fs.writeFileSync('src/views/Mushaf.tsx', code);
