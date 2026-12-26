const SCRIPT_FONTS = {
  'hi-IN': 'Baloo+2:wght@500;600;700;800', // Baloo 2 supports Devanagari & Latin
  'mr-IN': 'Baloo+2:wght@500;600;700;800',
  'en-IN': 'Baloo+2:wght@500;600;700;800',
  'bn-IN': 'Baloo+Da+2:wght@500;600;700;800',
  'ta-IN': 'Baloo+Thambi+2:wght@500;600;700;800',
  'te-IN': 'Baloo+Tammudu+2:wght@500;600;700;800',
  'gu-IN': 'Baloo+Bhai+2:wght@500;600;700;800',
  'od-IN': 'Baloo+Bhaina+2:wght@500;600;700;800',
  'ml-IN': 'Baloo+Chettan+2:wght@500;600;700;800',
  'kn-IN': 'Baloo+Tamma+2:wght@500;600;700;800',
  'pa-IN': 'Baloo+Paaji+2:wght@500;600;700;800',
};

const loadedFonts = new Set(['en-IN', 'hi-IN', 'mr-IN']);

export function ensureScriptFont(languageCode) {
  if (!languageCode || loadedFonts.has(languageCode)) return;
  const family = SCRIPT_FONTS[languageCode];
  if (!family || typeof document === 'undefined') return;

  loadedFonts.add(languageCode);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  document.head.appendChild(link);
}
