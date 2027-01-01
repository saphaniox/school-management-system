export const supportedLanguages = [
  'en', 'sw', 'fr', 'ar', 'es', 'pt', 'zh', 'hi', 'bn', 'ur', 'de', 'nl', 'ja', 'ko', 'ru',
] as const;

export type LanguageCode = (typeof supportedLanguages)[number];
