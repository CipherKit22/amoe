const MYANMAR_DIGITS = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'];

export function toMyanmarDigits(input: number | string): string {
  return String(input).replace(/\d/g, (digit) => MYANMAR_DIGITS[Number(digit)] ?? digit);
}

export function formatMmk(amount: number): string {
  return `${toMyanmarDigits(amount.toLocaleString('en-US'))} ကျပ်`;
}
