const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

// Fix action button condition
code = code.replace(
  "{mode === 'read' ? (",
  "{(mode === 'read' || mode === 'memorize') ? ("
);

// Fix repetition UI condition to show in memorize as well if needed, but it says "mode === 'read'". Let's leave repetitions for 'read' only, or maybe change to 'read' || 'memorize'.
code = code.replace(
  "{repetitions.length > 0 && mode === 'read' && (",
  "{repetitions.length > 0 && (mode === 'read' || mode === 'memorize') && ("
);

// In the handleSpokenText, we want to auto-reveal words in memorize mode.
// Actually, if we use toleranceMode in memorize, it should work fine, but we also want words to be visible once spoken in memorize.
// Currently in the word map:
// isObscured = mode === 'memorize' && !revealedAyahs.has(i);
// We want words before activeWordIndex to NOT be obscured, even if !revealedAyahs.has(i).
const oldObscured = "const isObscured = mode === 'memorize' && !revealedAyahs.has(i);";
const newObscured = "const isObscured = mode === 'memorize' && !revealedAyahs.has(i) && wIdx >= activeWordIndex;";
code = code.replace(oldObscured, newObscured);

fs.writeFileSync('src/views/Mushaf.tsx', code);
