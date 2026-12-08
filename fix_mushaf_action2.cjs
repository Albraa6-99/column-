const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

const oldObscured = "const isObscured = mode === 'memorize' && !revealedAyahs.has(i) && wIdx >= activeWordIndex;";
const newObscured = "const isObscured = mode === 'memorize' && !revealedAyahs.has(i) && (i > activeAyahIndex || (i === activeAyahIndex && wIdx >= activeWordIndex));";
code = code.replace(oldObscured, newObscured);

fs.writeFileSync('src/views/Mushaf.tsx', code);
