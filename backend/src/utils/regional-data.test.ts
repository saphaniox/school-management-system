import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasMaximumCurrencyPrecision,
  isSupportedCountry,
  isSupportedCurrency,
  isSupportedTimeZone,
  isValidPhoneNumber,
  supportedLanguages,
} from './regional-data.js';

test('regional validation supports country names and active ISO currencies', () => {
  assert.equal(isSupportedCountry('Uganda'), true);
  assert.equal(isSupportedCountry('new zealand'), true);
  assert.equal(isSupportedCountry('Atlantis'), false);
  assert.equal(isSupportedCurrency('ugx'), true);
  assert.equal(isSupportedCurrency('JPY'), true);
  assert.equal(isSupportedCurrency('ZZZ'), false);
});

test('money amounts support up to four currency decimal places', () => {
  assert.equal(hasMaximumCurrencyPrecision(100), true);
  assert.equal(hasMaximumCurrencyPrecision(100.123), true);
  assert.equal(hasMaximumCurrencyPrecision(100.1234), true);
  assert.equal(hasMaximumCurrencyPrecision(0.3 - 0.1), true);
  assert.equal(hasMaximumCurrencyPrecision(100.12345), false);
});

test('regional settings support IANA time zones and the initial language set', () => {
  assert.equal(isSupportedTimeZone('Africa/Kampala'), true);
  assert.equal(isSupportedTimeZone('Mars/Olympus'), false);
  assert.ok(supportedLanguages.includes('sw'));
  assert.ok(supportedLanguages.includes('ar'));
});

test('phone validation accepts international and national forms, rejects invalid input', () => {
  assert.equal(isValidPhoneNumber('+256 700 000 000'), true);
  assert.equal(isValidPhoneNumber('(212) 555-0100'), true);
  assert.equal(isValidPhoneNumber(''), true);
  assert.equal(isValidPhoneNumber('call me maybe'), false);
  assert.equal(isValidPhoneNumber('+123'), false);
});
