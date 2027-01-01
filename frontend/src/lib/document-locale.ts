export function applyDocumentLocale(language: string, locale: string) {
  const region = locale.split('-').slice(1).join('-');
  document.documentElement.lang = region ? `${language}-${region}` : language;
  document.documentElement.dir = language === 'ar' || language === 'ur' ? 'rtl' : 'ltr';
}
