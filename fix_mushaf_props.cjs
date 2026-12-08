const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

const propsRegex = /interface MushafProps \{\s*initialSurah: number;\s*\}/;
const propsReplacement = `interface MushafProps {
  initialSurah: number;
  layout?: 'scroll' | 'book';
}`;
code = code.replace(propsRegex, propsReplacement);

const compRegex = /export function Mushaf\(\{ initialSurah \}: MushafProps\) \{/;
const compReplacement = `export function Mushaf({ initialSurah, layout = 'book' }: MushafProps) {`;
code = code.replace(compRegex, compReplacement);

fs.writeFileSync('src/views/Mushaf.tsx', code);
