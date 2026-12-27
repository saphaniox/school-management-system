export function roundMoney(value: number) {
  const scale = 10_000;
  return Math.round((value + Math.sign(value) * Number.EPSILON) * scale) / scale;
}

export function convertToBaseCurrency(amount: number, exchangeRate: number) {
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(exchangeRate) || exchangeRate <= 0) {
    throw new RangeError('Amount and exchange rate must be finite positive numbers.');
  }
  return roundMoney(amount * exchangeRate);
}

export function calculateTax(amount: number, ratePercent: number, isInclusive: boolean) {
  const rate = ratePercent / 100;
  if (isInclusive) {
    const tax = roundMoney(amount * rate / (1 + rate));
    return { subtotal: roundMoney(amount - tax), tax, total: roundMoney(amount) };
  }
  const tax = roundMoney(amount * rate);
  return { subtotal: roundMoney(amount), tax, total: roundMoney(amount + tax) };
}
