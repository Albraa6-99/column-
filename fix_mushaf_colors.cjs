const fs = require('fs');
let code = fs.readFileSync('src/views/Mushaf.tsx', 'utf8');

code = code.replace(/#e9c349/g, "var(--color-secondary)");
code = code.replace(/#121414/g, "var(--color-surface)");
code = code.replace(/#6effc0/g, "var(--color-primary)");

fs.writeFileSync('src/views/Mushaf.tsx', code);
