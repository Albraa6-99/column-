const fs = require('fs');
let code = fs.readFileSync('src/views/Home.tsx', 'utf8');

const interfaceRegex = /interface HomeProps \{[\s\S]*?\}/;
const interfaceReplacement = `interface HomeProps {
  onSelectSurah: (surahNumber: number) => void;
  theme: 'dark' | 'light';
  setTheme: (t: 'dark' | 'light') => void;
  appStyle: 'default' | 'glass' | 'minimal';
  setAppStyle: (s: 'default' | 'glass' | 'minimal') => void;
  mushafLayout: 'scroll' | 'book';
  setMushafLayout: (l: 'scroll' | 'book') => void;
}`;
code = code.replace(interfaceRegex, interfaceReplacement);

const propsRegex = /export function Home\(\{ onSelectSurah \}: HomeProps\) \{/;
const propsReplacement = `export function Home({ onSelectSurah, theme, setTheme, appStyle, setAppStyle, mushafLayout, setMushafLayout }: HomeProps) {`;
code = code.replace(propsRegex, propsReplacement);

const settingsRegex = /<h3 className="font-bold text-\[var\(--color-on-surface\)\]">إعدادات الإشعارات<\/h3>[\s\S]*?<\/div>[\s\S]*?<\/div>/;
const settingsReplacement = `<h3 className="font-bold text-[var(--color-on-surface)] text-xl border-b border-[var(--color-surface-variant)] pb-2 mb-2">الإعدادات والتخصيص</h3>
          
          <div className="flex flex-col gap-6 mt-2">
            {/* Notifications */}
            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">إشعارات الورد اليومي</span>
              <p className="text-sm text-[var(--color-on-surface-variant)]">حدد موعداً لتذكيرك بوردك اليومي.</p>
              <div className="flex gap-4 items-center mt-2">
                <input 
                  type="time" 
                  value={reminderTime}
                  onChange={(e) => handleSetReminder(e.target.value)}
                  className="bg-[var(--color-surface)] border border-[var(--color-surface-variant)] rounded-xl px-4 py-2 text-[var(--color-on-surface)]"
                />
                {reminderTime && (
                  <button onClick={() => handleSetReminder('')} className="text-[var(--color-error)] text-sm font-bold bg-[var(--color-error-dim)]/20 px-3 py-1.5 rounded-lg">
                    إلغاء التذكير
                  </button>
                )}
              </div>
            </div>

            {/* Theme / Appearance */}
            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">المظهر والتصميم</span>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button onClick={() => setTheme('dark')} className={\`p-3 rounded-xl border transition-colors \${theme === 'dark' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>الوضع الداكن</button>
                <button onClick={() => setTheme('light')} className={\`p-3 rounded-xl border transition-colors \${theme === 'light' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>الوضع الفاتح</button>
              </div>
            </div>

            {/* UI Style */}
            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">شكل واجهة التطبيق</span>
              <div className="grid grid-cols-3 gap-2 mt-2">
                <button onClick={() => setAppStyle('glass')} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'glass' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>زجاجي عصري</button>
                <button onClick={() => setAppStyle('default')} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'default' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>عادي مقوس</button>
                <button onClick={() => setAppStyle('minimal')} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'minimal' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>بسيط مستطيل</button>
              </div>
            </div>

            {/* Mushaf Layout */}
            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">تخطيط المصحف</span>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button onClick={() => setMushafLayout('book')} className={\`p-3 rounded-xl border text-sm transition-colors \${mushafLayout === 'book' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>صفحات (السحب يميناً ويساراً)</button>
                <button onClick={() => setMushafLayout('scroll')} className={\`p-3 rounded-xl border text-sm transition-colors \${mushafLayout === 'scroll' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>تمرير للأسفل (قائمة طويلة)</button>
              </div>
            </div>

          </div>
        </div>`;
code = code.replace(settingsRegex, settingsReplacement);

// Beta Notice
const headerSection = `<header className="flex items-start justify-between pt-8 mb-8">
        <div className="flex flex-col gap-2">`;
const headerWithBeta = `<header className="flex items-start justify-between pt-8 mb-8">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 mb-2">
            <span className="px-3 py-1 bg-[var(--color-secondary)]/20 text-[var(--color-secondary)] text-xs font-bold rounded-full">نسخة تجريبية (Beta)</span>
          </div>`;
code = code.replace(headerSection, headerWithBeta);

fs.writeFileSync('src/views/Home.tsx', code);
