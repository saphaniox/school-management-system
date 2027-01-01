import { countries, getCountryCode, languages } from 'countries-list';
import { currencies } from 'countries-list/currencies';
import { applyDocumentLocale } from './document-locale';
import { supportedLanguages } from './language-codes';
import type { LanguageCode } from './language-codes';

export { supportedLanguages } from './language-codes';
export type { LanguageCode } from './language-codes';

export const languageOptions = supportedLanguages.map((code) => ({
  code,
  name: languages[code].native,
}));

const intlWithSupportedValues = Intl as typeof Intl & {
  supportedValuesOf?: (key: 'timeZone') => string[];
};
export const timeZoneOptions = [...new Set(['UTC', ...(intlWithSupportedValues.supportedValuesOf?.('timeZone') ?? [])])].sort();

export const countryOptions = Object.entries(countries)
  .map(([code, country]) => ({ code, name: country.name }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const currencyOptions = Object.entries(currencies)
  .filter(([, currency]) => !currency.withdrawn)
  .map(([code, currency]) => ({ code, name: currency.name }))
  .sort((a, b) => a.name.localeCompare(b.name));

export function defaultCurrencyForCountry(countryName: string) {
  const country = Object.values(countries).find(({ name }) => name === countryName);
  return country?.currency.find((code) => !currencies[code]?.withdrawn) ?? 'USD';
}

export function currencyStep(currencyCode: string) {
  const decimals = Object.entries(currencies).find(([code]) => code === currencyCode)?.[1].decimals ?? 2;
  return (10 ** -decimals).toString();
}

export function localeForSchool(language: LanguageCode, countryName: string) {
  const countryCode = getCountryCode(countryName);
  return countryCode ? `${language}-${countryCode}` : language;
}

export function configureDocumentLocale(language: LanguageCode, countryName: string) {
  applyDocumentLocale(language, localeForSchool(language, countryName));
}
