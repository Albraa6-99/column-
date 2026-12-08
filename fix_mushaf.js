const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

// The code got corrupted at `ode('listen'); stopListening(); }}` and at `//                    onClick={() => {`
// Let's replace the whole Modes Toggle section:
const brokenModesToggleRegex = /<div className="fixed top-24 left-1\/2 -translate-x-1\/2 z-40 bg-\[var\(--color-surface-container\)\] border border-\[var\(--color-surface-variant\)\] rounded-full p-1 flex shadow-xl">[\s\S]*?<\/div>ode\('listen'\)[\s\S]*?<\/div>/;

const correctModesToggle = `<div className="fixed top-24 left-1/2 -translate-x-1/2 z-40 bg-[var(--color-surface-container)] border border-[var(--color-surface-variant)] rounded-full p-1 flex shadow-xl">
        <button onClick={() => { setMode('read'); if(playingAyah) {audioRef.current?.pause(); setPlayingAyah(null);} }} className={cn("px-6 py-2 rounded-full flex items-center gap-2 text-sm font-bold transition-colors whitespace-nowrap", mode === 'read' ? "bg-[var(--color-surface-variant)] text-[var(--color-primary)]" : "text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]")}>
          <Book size={18}/> قراءة وتصحيح
        </button>
        <button onClick={() => { setMode('listen'); stopListening(); }} className={cn("px-6 py-2 rounded-full flex items-center gap-2 text-sm font-bold transition-colors whitespace-nowrap", mode === 'listen' ? "bg-[var(--color-surface-variant)] text-[var(--color-primary)]" : "text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]")}>
          <Headphones size={18}/> استماع
        </button>
        <button onClick={() => { setMode('memorize'); if(playingAyah) {audioRef.current?.pause(); setPlayingAyah(null);} }} className={cn("px-6 py-2 rounded-full flex items-center gap-2 text-sm font-bold transition-colors whitespace-nowrap", mode === 'memorize' ? "bg-[var(--color-surface-variant)] text-[var(--color-primary)]" : "text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]")}>
          <Check size={18}/> تسميع
        </button>
      </div>`;

code = code.replace(brokenModesToggleRegex, correctModesToggle);

// Now fix the word map loop
const brokenWordMapRegex = /\/\/\s+onClick=\{\(\) => \{[\s\S]*?\}\)}or-primary\)\]", \(isError \|\| isSessionMistake\) && "text-\[var\(--color-error\)\] bg-\[var\(--color-error-dim\)\]\/30 border-b-2 border-\[var\(--color-error\)\]", isError && "animate-pulse", !isCurrentWord && !isError && !isSessionMistake && !isPassed && playingAyah !== ayah\.number && "text-\[var\(--color-on-surface\)\]"\)}>[\s\S]*?<\/span>[\s\S]*?\);[\s\S]*?\}\)}/;

const correctWordMap = `// For Al-Fatihah Ayah 1 (Bismillah), render as a block title
                const isFatihahBismillah = surah.number === 1 && ayah.numberInSurah === 1;
                const inStarRange = targetStars.length === 2 && i > targetStars[0] && i < targetStars[1];

                return (
                  <span 
                    key={ayah.number} 
                    ref={i === activeAyahIndex ? activeAyahRef : null} 
                    onClick={() => {
                      if (mode === 'listen') {
                        playAyah(ayah.number, i);
                      } else {
                        if (mode === 'memorize') {
                          setRevealedAyahs(prev => new Set(prev).add(i));
                        }
                        handleBackwardJump(i);
                        setActiveAyahIndex(i);
                        setActiveWordIndex(0);
                        setErrorWordIndex(null);
                        setErrorCount(0);
                      }
                    }}
                    className={cn(
                      "font-quran px-1 transition-colors duration-500 rounded-lg cursor-pointer hover:bg-[var(--color-surface-variant)]/50", 
                      isFatihahBismillah ? "block w-full text-center text-3xl text-[var(--color-secondary)] mb-6" : "inline text-3xl md:text-4xl",
                      inStarRange && "bg-[#e9c349]/5",
                      playingAyah === ayah.number && "bg-[#6effc0]/10 text-[var(--color-primary)]",
                      isListening && i === activeAyahIndex && mode !== 'memorize' && "bg-[var(--color-surface-variant)]/40"
                    )}
                  >
                    {ayahWords.map((word, wIdx) => {
                      const isCurrentWord = isActiveAyah && wIdx === activeWordIndex;
                      const isError = isActiveAyah && wIdx === errorWordIndex;
                      const isPassed = isActiveAyah && wIdx < activeWordIndex;
                      const isSessionMistake = sessionMistakesRef.current.some(m => m.ayahNumber === ayah.number && m.wordIndex === wIdx);
                      
                      const isObscured = mode === 'memorize' && !revealedAyahs.has(i);

                      return (
                        <span key={wIdx} className={cn("relative inline-block mx-1 transition-all", 
                          isCurrentWord && !isError && !isSessionMistake && mode !== 'memorize' && "text-[var(--color-secondary)] font-bold", 
                          isPassed && !isSessionMistake && mode !== 'memorize' && "text-[var(--color-primary)]", 
                          (isError || isSessionMistake) && "text-[var(--color-error)] bg-[var(--color-error-dim)]/30 border-b-2 border-[var(--color-error)]", 
                          isError && "animate-pulse", 
                          !isCurrentWord && !isError && !isSessionMistake && !isPassed && playingAyah !== ayah.number && !isObscured && "text-[var(--color-on-surface)]",
                          isObscured && !isError && !isSessionMistake && "text-transparent bg-[var(--color-surface-variant)]/50 rounded select-none"
                        )}>
                          {word}
                        </span>
                      );
                    })}`;

code = code.replace(brokenWordMapRegex, correctWordMap);

fs.writeFileSync('src/views/Mushaf.tsx', code);
