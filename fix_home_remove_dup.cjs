const fs = require('fs');
let code = fs.readFileSync('src/views/Home.tsx', 'utf8');

const strToRemove = `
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

code = code.replace(strToRemove, "");

// also remove any remaining errors where we might have leftover braces
// Actually it should be fine. We just remove lines 128 to 148 exactly.
let lines = code.split('\\n');
lines.splice(126, 22);
fs.writeFileSync('src/views/Home.tsx', lines.join('\\n'));
