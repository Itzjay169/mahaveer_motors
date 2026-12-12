export function formatINR(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatLakhs(amount: number): string {
  if (amount >= 100000) {
    const lakhs = amount / 100000;
    return `₹${lakhs.toFixed(2).replace(/\.00$/, "")} Lakh`;
  }
  return formatINR(amount);
}

export function calculateMonthlyEmi(
  principalPrice: number,
  downPaymentPercent = 20,
  annualRate = 9.75,
  tenureMonths = 60
): number {
  if (!Number.isFinite(tenureMonths) || tenureMonths <= 0) return 0;
  const loanAmount = Math.max(0, principalPrice * (1 - downPaymentPercent / 100));
  const monthlyRate = annualRate / 12 / 100;
  if (monthlyRate === 0) return Math.round(loanAmount / tenureMonths);
  const factor = Math.pow(1 + monthlyRate, tenureMonths);
  return Math.round((loanAmount * monthlyRate * factor) / (factor - 1));
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

/**
 * Reduce any phone input ("+91 77518 99701", "07751899701", "7751899701") to the
 * international digits used by tel: and wa.me links. Ten-digit Indian numbers get
 * the 91 country code; a leading trunk "0" is dropped.
 */
export function normalizePhoneDigits(rawPhone: string | null | undefined): string {
  let digits = (rawPhone ?? "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildTelUrl(rawPhone: string | null | undefined): string {
  return `tel:+${normalizePhoneDigits(rawPhone)}`;
}

/** "+91 77518 99701" style display for Indian numbers; anything else is shown as typed. */
export function formatPhoneDisplay(rawPhone: string | null | undefined): string {
  const digits = normalizePhoneDigits(rawPhone);
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return (rawPhone ?? "").trim();
}

export function buildWhatsAppUrl(
  rawPhone: string,
  message: string
): string {
  return `https://wa.me/${normalizePhoneDigits(rawPhone)}?text=${encodeURIComponent(message)}`;
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

/** Today's date as YYYY-MM-DD in India Standard Time (the dealership's local date). */
export function todayIso(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}
