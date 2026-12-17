/**
 * Integer-paise money utilities. All monetary amounts are stored and calculated
 * as whole integer paise (1 INR = 100 paise) to avoid floating-point drift.
 */

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  AED: "AED ",
};

export function formatPaise(paise: number, currency = "INR"): string {
  const safePaise = Math.trunc(Number.isFinite(paise) ? paise : 0);
  const symbol = CURRENCY_SYMBOLS[currency.toUpperCase()] ?? `${currency} `;
  const isNegative = safePaise < 0;
  const absPaise = Math.abs(safePaise);
  const whole = Math.floor(absPaise / 100);
  const rem = absPaise % 100;
  const formattedWhole = whole.toLocaleString("en-IN");
  const suffix = rem === 0 ? "" : `.${String(rem).padStart(2, "0")}`;
  return `${isNegative ? "-" : ""}${symbol}${formattedWhole}${suffix}`;
}

export function rupeesInputToPaise(input: string | number): number {
  const raw = String(input).trim();
  if (!raw) return 0;
  const match = raw.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.round(parsed * 100);
  }
  const rupees = parseInt(match[1], 10);
  const dec = (match[2] ?? "").padEnd(2, "0");
  const paise = parseInt(dec, 10);
  return rupees * 100 + paise;
}

export function paiseToRupeesString(paise: number): string {
  const safe = Math.max(0, Math.trunc(paise));
  const whole = Math.floor(safe / 100);
  const rem = safe % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

export function calculateTotalsPaise(params: {
  subtotalPaise: number;
  taxPercent: number;
  serviceChargePercent: number;
}): {
  subtotalPaise: number;
  taxPaise: number;
  serviceChargePaise: number;
  totalPaise: number;
} {
  const subtotalPaise = Math.max(0, Math.trunc(params.subtotalPaise));
  const taxBasisPoints = Math.max(0, Math.round(Number(params.taxPercent || 0) * 100));
  const scBasisPoints = Math.max(
    0,
    Math.round(Number(params.serviceChargePercent || 0) * 100)
  );

  const taxPaise = Math.round((subtotalPaise * taxBasisPoints) / 10000);
  const serviceChargePaise = Math.round((subtotalPaise * scBasisPoints) / 10000);
  const totalPaise = subtotalPaise + taxPaise + serviceChargePaise;

  return {
    subtotalPaise,
    taxPaise,
    serviceChargePaise,
    totalPaise,
  };
}

