const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

const propsRegex = /interface MushafProps \{\s*initialSurah: number;\s*\}/;
const propsReplacement = `interface MushafProps {
  initialSurah: number;
  layout: 'scroll' | 'book';
}`;
code = code.replace(propsRegex, propsReplacement);

const compRegex = /export function Mushaf\(\{ initialSurah \}: MushafProps\) \{/;
const compReplacement = `export function Mushaf({ initialSurah, layout }: MushafProps) {`;
code = code.replace(compRegex, compReplacement);

// Use ui-panel instead of just bg-[var(--color-surface-container)] rounded-[24px] shadow-2xl etc
code = code.replace(/bg-\[var\(--color-surface-container\)\] p-6 md:p-12 rounded-\[24px\] shadow-2xl border border-\[var\(--color-surface-variant\)\]\/30/g, "ui-panel p-6 md:p-12");
code = code.replace(/bg-\[var\(--color-surface-container\)\] p-6 md:p-8 rounded-\[24px\] shadow-2xl border border-\[var\(--color-surface-variant\)\]\/50/g, "ui-panel p-6 md:p-8");
code = code.replace(/bg-\[var\(--color-surface-container\)\] border border-\[var\(--color-surface-variant\)\] rounded-full p-1 flex shadow-xl/g, "ui-panel !rounded-full p-1 flex");

const layoutRegex = /portrait:flex portrait:flex-row-reverse portrait:overflow-x-auto portrait:snap-x portrait:snap-mandatory portrait:hide-scrollbar portrait:gap-8 landscape:overflow-y-auto landscape:block/g;
const layoutReplacement = `\${layout === 'book' ? 'portrait:flex portrait:flex-row-reverse portrait:overflow-x-auto portrait:snap-x portrait:snap-mandatory portrait:hide-scrollbar portrait:gap-8 landscape:overflow-y-auto landscape:block' : 'overflow-y-auto block'}`;
// Wait, the regex won't work on the exact string because of template literals maybe?
code = code.replace(
  `className="pt-40 pb-48 px-4 md:px-8 w-full max-w-4xl mx-auto flex-1 portrait:flex portrait:flex-row-reverse portrait:overflow-x-auto portrait:snap-x portrait:snap-mandatory portrait:hide-scrollbar portrait:gap-8 landscape:overflow-y-auto landscape:block"`,
  "className={`pt-40 pb-48 px-4 md:px-8 w-full max-w-4xl mx-auto flex-1 ${layout === 'book' ? 'portrait:flex portrait:flex-row-reverse portrait:overflow-x-auto portrait:snap-x portrait:snap-mandatory portrait:hide-scrollbar portrait:gap-8 landscape:overflow-y-auto landscape:block' : 'overflow-y-auto block'}`}"
);

// We need to also fix the "portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8"
code = code.replace(
  `ui-panel p-6 md:p-12 portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8"`,
  "ui-panel p-6 md:p-12 ${layout === 'book' ? 'portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8' : 'w-full mb-8'}\""
);
// Above replace uses `\"` which doesn't turn the className into a template literal.
code = code.replace(
  `className="flex flex-col gap-8 text-center ui-panel p-6 md:p-12 ${layout === 'book' ? 'portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8' : 'w-full mb-8'}"`,
  "className={`flex flex-col gap-8 text-center ui-panel p-6 md:p-12 ${layout === 'book' ? 'portrait:w-full portrait:flex-shrink-0 portrait:snap-center portrait:h-full portrait:overflow-y-auto landscape:mb-8' : 'w-full mb-8'}`}"
);

fs.writeFileSync('src/views/Mushaf.tsx', code);
