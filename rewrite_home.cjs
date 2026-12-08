const fs = require('fs');

const code = `import { useState, useEffect } from 'react';
import { fetchSurahsList, SurahMeta } from '../lib/quranUtils';
import { BookOpen, Bell } from 'lucide-react';
import { useSettings } from '../SettingsContext';

interface HomeProps {
  onSelectSurah: (surahNumber: number) => void;
}

export function Home({ onSelectSurah }: HomeProps) {
  const { theme, appStyle, colorTheme, mushafLayout, micStyle, updateSettings } = useSettings();
  const [surahs, setSurahs] = useState<SurahMeta[]>([]);
  const [search, setSearch] = useState('');
  const [reminderTime, setReminderTime] = useState(localStorage.getItem('rattil_reminder_time') || '');
  const [showSettings, setShowSettings] = useState(false);
  
  useEffect(() => {
    fetchSurahsList().then(setSurahs).catch(console.error);
  }, []);

  const handleSetReminder = (time: string) => {
    setReminderTime(time);
    if (time) {
      localStorage.setItem('rattil_reminder_time', time);
      if (Notification.permission !== 'granted') {
        Notification.requestPermission();
      }
    } else {
      localStorage.removeItem('rattil_reminder_time');
    }
  };

  const filteredSurahs = surahs.filter(s => s.name.includes(search));

  return (
    <div className="w-full pt-12 pb-32 min-h-screen px-6" dir="rtl">
      <header className="flex items-start justify-between pt-8 mb-8">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 mb-2">
            <span className="px-3 py-1 bg-[var(--color-secondary)]/20 text-[var(--color-secondary)] text-xs font-bold rounded-full">نسخة تجريبية (Beta)</span>
          </div>
          <h1 className="text-4xl text-[var(--color-secondary)] leading-tight font-quran">
            رتِّل
          </h1>
          <p className="text-[var(--color-on-surface-variant)]">رفيقك الذكي لتلاوة وحفظ القرآن الكريم</p>
        </div>
        <button onClick={() => setShowSettings(!showSettings)} className="p-3 bg-[var(--color-surface-container)] rounded-full text-[var(--color-on-surface)] hover:text-[var(--color-primary)] transition-colors">
          <Bell size={20} />
        </button>
      </header>

      {showSettings && (
        <div className="mb-8 p-6 ui-panel flex flex-col gap-4">
          <h3 className="font-bold text-[var(--color-on-surface)] text-xl border-b border-[var(--color-surface-variant)] pb-2 mb-2">الإعدادات والتخصيص</h3>
          
          <div className="flex flex-col gap-6 mt-2">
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

            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">المظهر (داكن/فاتح)</span>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button onClick={() => updateSettings({ theme: 'dark' })} className={\`p-3 rounded-xl border transition-colors \${theme === 'dark' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>داكن</button>
                <button onClick={() => updateSettings({ theme: 'light' })} className={\`p-3 rounded-xl border transition-colors \${theme === 'light' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>فاتح</button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">الألوان (Color Palette)</span>
              <div className="grid grid-cols-3 gap-2 mt-2">
                <button onClick={() => updateSettings({ colorTheme: 'emerald' })} className={\`p-3 rounded-xl border text-sm transition-colors \${colorTheme === 'emerald' ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-white' : 'border-[var(--color-surface-variant)]'}\`}>زمردي (أخضر)</button>
                <button onClick={() => updateSettings({ colorTheme: 'blue' })} className={\`p-3 rounded-xl border text-sm transition-colors \${colorTheme === 'blue' ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-white' : 'border-[var(--color-surface-variant)]'}\`}>سماوي (أزرق)</button>
                <button onClick={() => updateSettings({ colorTheme: 'purple' })} className={\`p-3 rounded-xl border text-sm transition-colors \${colorTheme === 'purple' ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-white' : 'border-[var(--color-surface-variant)]'}\`}>أرجواني (بنفسجي)</button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">شكل واجهة التطبيق</span>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mt-2">
                <button onClick={() => updateSettings({ appStyle: 'liquid' })} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'liquid' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>Liquid Glass</button>
                <button onClick={() => updateSettings({ appStyle: 'glass' })} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'glass' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>زجاجي بسيط</button>
                <button onClick={() => updateSettings({ appStyle: 'default' })} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'default' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>عادي مقوس</button>
                <button onClick={() => updateSettings({ appStyle: 'minimal' })} className={\`p-3 rounded-xl border text-sm transition-colors \${appStyle === 'minimal' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>بسيط مستطيل</button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">تخطيط المصحف</span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-2">
                <button onClick={() => updateSettings({ mushafLayout: 'book' })} className={\`p-3 rounded-xl border text-sm transition-colors \${mushafLayout === 'book' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>كتاب (أفقي)</button>
                <button onClick={() => updateSettings({ mushafLayout: 'scroll' })} className={\`p-3 rounded-xl border text-sm transition-colors \${mushafLayout === 'scroll' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>تمرير للأسفل</button>
                <button onClick={() => updateSettings({ mushafLayout: 'classic' })} className={\`p-3 rounded-xl border text-sm transition-colors \${mushafLayout === 'classic' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>كلاسيكي</button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-bold text-[var(--color-on-surface)]">شكل زر الميكروفون</span>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button onClick={() => updateSettings({ micStyle: 'glow' })} className={\`p-3 rounded-xl border text-sm transition-colors \${micStyle === 'glow' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>متوهج وبارز</button>
                <button onClick={() => updateSettings({ micStyle: 'minimal' })} className={\`p-3 rounded-xl border text-sm transition-colors \${micStyle === 'minimal' ? 'border-[var(--color-primary)] bg-[var(--color-primary-dim)]/20 text-[var(--color-primary)]' : 'border-[var(--color-surface-variant)]'}\`}>بسيط (أيقونة فقط)</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mb-6">
        <input
          type="text"
          placeholder="ابحث عن سورة..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full ui-panel px-4 py-4 text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] transition-colors"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredSurahs.map((surah) => (
          <button
            key={surah.number}
            onClick={() => onSelectSurah(surah.number)}
            className="flex items-center justify-between p-5 ui-panel hover:border-[var(--color-primary)]/50 transition-all group"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[var(--color-primary)]/10 flex items-center justify-center text-[var(--color-primary)] font-bold">
                {surah.number}
              </div>
              <div className="flex flex-col items-start">
                <span className="text-xl font-quran text-[var(--color-on-surface)] group-hover:text-[var(--color-secondary)] transition-colors">{surah.name}</span>
                <span className="text-[12px] text-[var(--color-on-surface-variant)]">{surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} • {surah.numberOfAyahs} آية</span>
              </div>
            </div>
            <BookOpen className="text-[var(--color-surface-variant)] group-hover:text-[var(--color-primary)] transition-colors" size={24} />
          </button>
        ))}
      </div>
    </div>
  );
}
`;

fs.writeFileSync('src/views/Home.tsx', code);
