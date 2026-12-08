const fs = require('fs');
let code = fs.readFileSync('src/views/Home.tsx', 'utf8');

const propsRegex = /interface HomeProps \{\s*onSelectSurah: \(surahNumber: number\) => void;\s*theme: 'dark' \| 'light';\s*setTheme: \(t: 'dark' \| 'light'\) => void;\s*appStyle: 'default' \| 'glass' \| 'minimal';\s*setAppStyle: \(s: 'default' \| 'glass' \| 'minimal'\) => void;\s*mushafLayout: 'scroll' \| 'book';\s*setMushafLayout: \(l: 'scroll' \| 'book'\) => void;\s*\}/;
const propsReplacement = `interface HomeProps {
  onSelectSurah: (surahNumber: number) => void;
}`;
code = code.replace(propsRegex, propsReplacement);

const compRegex = /export function Home\(\{ onSelectSurah, theme, setTheme, appStyle, setAppStyle, mushafLayout, setMushafLayout \}: HomeProps\) \{/;
const compReplacement = `import { useSettings } from '../SettingsContext';\nexport function Home({ onSelectSurah }: HomeProps) {\n  const { theme, appStyle, colorTheme, mushafLayout, micStyle, updateSettings } = useSettings();`;
code = code.replace(compRegex, compReplacement);

const settingsAreaRegex = /\{\/\* Theme \/ Appearance \*\/\}[\s\S]*?<\/div>\s*<\/div>/;
const settingsAreaReplacement = `{/* Theme / Appearance */}
            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">المظهر (داكن/فاتح)</span>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button onClick={() => updateSettings({ theme: 'dark' })} className={\`p-3 rounded-xl border transition-colors \${theme === 'dark' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>داكن</button>
                <button onClick={() => updateSettings({ theme: 'light' })} className={\`p-3 rounded-xl border transition-colors \${theme === 'light' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>فاتح</button>
              </div>
            </div>

            {/* Colors */}
            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">الألوان (Color Palette)</span>
              <div className="grid grid-cols-3 gap-2 mt-2">
                <button onClick={() => updateSettings({ colorTheme: 'emerald' })} className={\`p-3 rounded-xl border text-sm transition-colors \${colorTheme === 'emerald' ? 'border-[#6effc0] bg-[#6effc0]/20 text-white' : 'border-[var(--color-surface-variant)]'}\`}>زمردي (أخضر)</button>
                <button onClick={() => updateSettings({ colorTheme: 'blue' })} className={\`p-3 rounded-xl border text-sm transition-colors \${colorTheme === 'blue' ? 'border-[#5cb8ff] bg-[#5cb8ff]/20 text-white' : 'border-[var(--color-surface-variant)]'}\`}>سماوي (أزرق)</button>
                <button onClick={() => updateSettings({ colorTheme: 'purple' })} className={\`p-3 rounded-xl border text-sm transition-colors \${colorTheme === 'purple' ? 'border-[#dcb8ff] bg-[#dcb8ff]/20 text-white' : 'border-[var(--color-surface-variant)]'}\`}>أرجواني (بنفسجي)</button>
              </div>
            </div>

            {/* UI Style */}
            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">شكل واجهة التطبيق</span>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mt-2">
                <button onClick={() => updateSettings({ appStyle: 'liquid' })} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'liquid' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>Liquid Glass</button>
                <button onClick={() => updateSettings({ appStyle: 'glass' })} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'glass' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>زجاجي بسيط</button>
                <button onClick={() => updateSettings({ appStyle: 'default' })} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'default' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>عادي مقوس</button>
                <button onClick={() => updateSettings({ appStyle: 'minimal' })} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'minimal' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>بسيط مستطيل</button>
              </div>
            </div>

            {/* Mushaf Layout */}
            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">تخطيط المصحف</span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-2">
                <button onClick={() => updateSettings({ mushafLayout: 'book' })} className={\`p-3 rounded-xl border text-sm transition-colors \${mushafLayout === 'book' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>كتاب (أفقي)</button>
                <button onClick={() => updateSettings({ mushafLayout: 'scroll' })} className={\`p-3 rounded-xl border text-sm transition-colors \${mushafLayout === 'scroll' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>تمرير للأسفل</button>
                <button onClick={() => updateSettings({ mushafLayout: 'classic' })} className={\`p-3 rounded-xl border text-sm transition-colors \${mushafLayout === 'classic' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>كلاسيكي</button>
              </div>
            </div>

            {/* Mic Style */}
            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">شكل زر الميكروفون</span>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button onClick={() => updateSettings({ micStyle: 'glow' })} className={\`p-3 rounded-xl border text-sm transition-colors \${micStyle === 'glow' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>متوهج وبارز</button>
                <button onClick={() => updateSettings({ micStyle: 'minimal' })} className={\`p-3 rounded-xl border text-sm transition-colors \${micStyle === 'minimal' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>بسيط (أيقونة فقط)</button>
              </div>
            </div>

          </div>
        </div>`;
code = code.replace(settingsAreaRegex, settingsAreaReplacement);

fs.writeFileSync('src/views/Home.tsx', code);
