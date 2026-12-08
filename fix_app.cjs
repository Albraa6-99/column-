const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

code = `import { useState, useEffect } from 'react';
import { BottomNav } from './components/BottomNav';
import { Home } from './views/Home';
import { Mushaf } from './views/Mushaf';
import { HistoryView } from './views/HistoryView';
import { type Tab } from './types';
import { Moon, Sun } from 'lucide-react';
import { useSettings } from './SettingsContext';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [selectedSurah, setSelectedSurah] = useState<number>(1);
  const { theme, updateSettings } = useSettings();

  // Notifications logic
  useEffect(() => {
    const interval = setInterval(() => {
      const reminderTime = localStorage.getItem('rattil_reminder_time');
      if (reminderTime && Notification.permission === 'granted') {
        const now = new Date();
        const current = \`\${now.getHours().toString().padStart(2, '0')}:\${now.getMinutes().toString().padStart(2, '0')}\`;
        const lastNotified = localStorage.getItem('rattil_last_notified');
        const today = now.toDateString();
        
        if (current === reminderTime && lastNotified !== today) {
           new Notification('رتِّل - ورد القرآن', {
             body: 'حان الآن موعد وردك من تلاوة وتسميع القرآن الكريم.'
           });
           localStorage.setItem('rattil_last_notified', today);
        }
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const toggleTheme = () => {
    updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' });
  };

  const goToMushaf = (surahNumber: number) => {
    setSelectedSurah(surahNumber);
    setActiveTab('mushaf');
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'home': return <Home onSelectSurah={goToMushaf} />;
      case 'mushaf': return <Mushaf initialSurah={selectedSurah} />;
      case 'history': return <HistoryView />;
      default: return <Home onSelectSurah={goToMushaf} />;
    }
  };

  return (
    <div className="w-full min-h-screen bg-[var(--color-surface)] text-[var(--color-on-surface)] font-ui selection:bg-[var(--color-primary)] selection:text-[var(--color-surface)]">
      {activeTab !== 'mushaf' && (
        <button 
          onClick={toggleTheme}
          className="fixed top-4 left-4 z-50 p-3 rounded-full bg-[var(--color-surface-container)] border border-[var(--color-surface-variant)] text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)] shadow-lg transition-all"
        >
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      )}
      {renderContent()}
      <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
}
`;

fs.writeFileSync('src/App.tsx', code);
