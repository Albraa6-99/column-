const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

const themeStateRegex = /const \[theme, setTheme\] = useState<'dark' \| 'light'>\('dark'\);/;
const themeStateReplacement = `const [theme, setTheme] = useState<'dark' | 'light'>(
    (localStorage.getItem('rattil_theme') as 'dark' | 'light') || 'dark'
  );
  const [appStyle, setAppStyle] = useState<'default' | 'glass' | 'minimal'>(
    (localStorage.getItem('rattil_style') as 'default' | 'glass' | 'minimal') || 'glass'
  );
  const [mushafLayout, setMushafLayout] = useState<'scroll' | 'book'>(
    (localStorage.getItem('rattil_mushaf_layout') as 'scroll' | 'book') || 'book'
  );`;

code = code.replace(themeStateRegex, themeStateReplacement);

const themeEffectRegex = /useEffect\(\(\) => \{\s*if \(theme === 'light'\) \{\s*document.documentElement.classList.add\('light'\);\s*\} else \{\s*document.documentElement.classList.remove\('light'\);\s*\}\s*\}, \[theme\]\);/;
const themeEffectReplacement = `useEffect(() => {
    if (theme === 'light') {
      document.documentElement.classList.add('light');
    } else {
      document.documentElement.classList.remove('light');
    }
    localStorage.setItem('rattil_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.remove('theme-glass', 'theme-minimal');
    if (appStyle === 'glass') document.documentElement.classList.add('theme-glass');
    if (appStyle === 'minimal') document.documentElement.classList.add('theme-minimal');
    localStorage.setItem('rattil_style', appStyle);
  }, [appStyle]);

  useEffect(() => {
    localStorage.setItem('rattil_mushaf_layout', mushafLayout);
  }, [mushafLayout]);`;

code = code.replace(themeEffectRegex, themeEffectReplacement);

const renderContentRegex = /case 'home': return <Home onSelectSurah=\{goToMushaf\} \/>;/;
const renderContentReplacement = `case 'home': return <Home onSelectSurah={goToMushaf} theme={theme} setTheme={setTheme} appStyle={appStyle} setAppStyle={setAppStyle} mushafLayout={mushafLayout} setMushafLayout={setMushafLayout} />;`;
code = code.replace(renderContentRegex, renderContentReplacement);
code = code.replace(/<Home onSelectSurah=\{goToMushaf\} \/>/g, `<Home onSelectSurah={goToMushaf} theme={theme} setTheme={setTheme} appStyle={appStyle} setAppStyle={setAppStyle} mushafLayout={mushafLayout} setMushafLayout={setMushafLayout} />`);

const mushafRenderRegex = /case 'mushaf': return <Mushaf initialSurah=\{selectedSurah\} \/>;/;
const mushafRenderReplacement = `case 'mushaf': return <Mushaf initialSurah={selectedSurah} layout={mushafLayout} />;`;
code = code.replace(mushafRenderRegex, mushafRenderReplacement);

fs.writeFileSync('src/App.tsx', code);
