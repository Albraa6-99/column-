const fs = require('fs');
let code = fs.readFileSync('src/views/Home.tsx', 'utf8');

// I'll just remove the duplicate parts
// The duplicate starts from the </div></div></div> and goes down to the end of the second mushaf layout.
// Instead, I'll rewrite the settings modal exactly as I want it.

const startIdx = code.indexOf('{showSettings && (');
const endIdx = code.indexOf(')}', startIdx);
if (startIdx !== -1 && endIdx !== -1) {
  const newSettings = `{showSettings && (
        <div className="mb-8 p-6 ui-panel flex flex-col gap-4">
          <h3 className="font-bold text-[var(--color-on-surface)] text-xl border-b border-[var(--color-surface-variant)] pb-2 mb-2">الإعدادات والتخصيص</h3>
          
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
                <button onClick={() => updateSettings({ colorTheme: 'emerald' })} className={\`p-3 rounded-xl border text-sm transition-colors \${colorTheme === 'emerald' ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-white' : 'border-[var(--color-surface-variant)]'}\`}>زمردي (أخضر)</button>
                <button onClick={() => updateSettings({ colorTheme: 'blue' })} className={\`p-3 rounded-xl border text-sm transition-colors \${colorTheme === 'blue' ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-white' : 'border-[var(--color-surface-variant)]'}\`}>سماوي (أزرق)</button>
                <button onClick={() => updateSettings({ colorTheme: 'purple' })} className={\`p-3 rounded-xl border text-sm transition-colors \${colorTheme === 'purple' ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-white' : 'border-[var(--color-surface-variant)]'}\`}>أرجواني (بنفسجي)</button>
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
  
  // replace from startIdx to endIdx (exclusive) with newSettings
  code = code.substring(0, startIdx) + newSettings + code.substring(endIdx);
}
fs.writeFileSync('src/views/Home.tsx', code);
