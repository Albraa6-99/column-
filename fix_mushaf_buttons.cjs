const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

code = code.replace(
  '"relative w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 group shadow-2xl"',
  '"relative w-20 h-20 ui-button flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 group shadow-2xl"'
);

code = code.replace(
  '"w-20 h-20 rounded-full bg-[#e9c349] text-[#121414] flex items-center justify-center shadow-[0_0_40px_rgba(233,195,73,0.3)] hover:scale-105 active:scale-95 transition-all"',
  '"w-20 h-20 ui-button bg-[#e9c349] text-[#121414] flex items-center justify-center shadow-[0_0_40px_rgba(233,195,73,0.3)] hover:scale-105 active:scale-95 transition-all"'
);

fs.writeFileSync('src/views/Mushaf.tsx', code);
