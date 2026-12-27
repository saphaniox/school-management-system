import { countries, getCountryCode } from 'countries-list';
import { currencies } from 'countries-list/currencies';

export const supportedLanguages = [
  'en', 'sw', 'fr', 'ar', 'es', 'pt', 'zh', 'hi', 'bn', 'ur', 'de', 'nl', 'ja', 'ko', 'ru',
] as const;

const countryNames = new Set(Object.values(countries).map(({ name }) => name.toLowerCase()));
const currencyCodes = new Set(
  Object.entries(currencies)
    .filter(([, currency]) => !currency.withdrawn)
    .map(([code]) => code)
);

export function isSupportedCountry(value: string) {
  return countryNames.has(value.toLowerCase());
}

export function isSupportedCurrency(value: string) {
  return currencyCodes.has(value.toUpperCase());
}

export function isValidPhoneNumber(value: string) {
  const phone = value.trim();
  if (!phone) return true;
  if (!/^\+?[0-9\s().-]+$/.test(phone)) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function hasMaximumCurrencyPrecision(value: number) {
  const rounded = Number(value.toFixed(4));
  const floatingPointTolerance = Number.EPSILON * Math.max(1, Math.abs(value)) * 4;
  return Math.abs(value - rounded) <= floatingPointTolerance;
}

export function isSupportedTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function localeForCountry(countryName: string) {
  const countryCode = Object.entries(countries)
    .find(([, country]) => country.name.toLowerCase() === countryName.trim().toLowerCase())?.[0]
    ?? getCountryCode(countryName);
  return countryCode ? `en-${countryCode}` : 'en';
}
