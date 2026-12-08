const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

// Replace MushafProps
code = code.replace(
  /interface MushafProps \{\s*initialSurah: number;\s*layout\?: 'scroll' \| 'book';\s*\}/,
  "interface MushafProps {\n  initialSurah: number;\n}"
);
code = code.replace(
  /export function Mushaf\(\{ initialSurah, layout = 'book' \}: MushafProps\) \{/,
  "import { useSettings } from '../SettingsContext';\nexport function Mushaf({ initialSurah }: MushafProps) {"
);

// Get layout from SettingsContext
code = code.replace(
  "export function Mushaf({ initialSurah }: MushafProps) {",
  "export function Mushaf({ initialSurah }: MushafProps) {\n  const { mushafLayout: layout, micStyle } = useSettings();"
);

// Mic button style
const oldMicButtonStr = `className={cn("relative w-20 h-20 ui-button flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 group shadow-2xl", isListening ? "bg-[var(--color-error-dim)] border-4 border-[var(--color-error)]" : "bg-[var(--color-primary-dim)] border border-[var(--color-primary)]/50")}`;

// Replace mic button className based on micStyle
// if micStyle === 'minimal', just a borderless icon.
// if micStyle === 'glow', the current glow approach.
// if micStyle === 'floating', a floating fab.
const newMicButtonStr = `className={cn(
                "relative flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 group shadow-2xl",
                micStyle === 'minimal' ? "w-16 h-16 bg-transparent" : "w-20 h-20 ui-button",
                isListening ? 
                  (micStyle === 'minimal' ? "text-[var(--color-error)]" : "bg-[var(--color-error-dim)] border-4 border-[var(--color-error)]") : 
                  (micStyle === 'minimal' ? "text-[var(--color-primary)]" : "bg-[var(--color-primary-dim)] border border-[var(--color-primary)]/50")
              )}`;
code = code.replace(oldMicButtonStr, newMicButtonStr);

fs.writeFileSync('src/views/Mushaf.tsx', code);
