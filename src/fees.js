function fields(invoice) {
  return { ...invoice.data, ...invoice };
}
export function closed(invoice) {
  return ["paid", "void", "voided", "cancelled", "canceled", "waived"].includes(
    String(invoice.status ?? "")
      .trim()
      .toLowerCase(),
  );
}
function amount(invoice, balance) {
  const f = fields(invoice),
    part = ["partial", "partially_paid"].includes(
      String(f.status ?? "")
        .trim()
        .toLowerCase(),
    );
  const raw = balance ? (f.balance_due ?? (part ? null : f.amount)) : f.amount;
  const text = String(raw ?? "").trim();
  if (!/^\d{1,18}(\.\d{1,6})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return {
    units: BigInt(whole + fraction),
    scale: fraction.length,
    currency: String(f.currency ?? "")
      .trim()
      .toUpperCase(),
  };
}
function display({ units, scale, currency }) {
  const s = String(units).padStart(scale + 1, "0");
  return [currency, scale ? s.slice(0, -scale) + "." + s.slice(-scale) : s]
    .filter(Boolean)
    .join(" ");
}
export function statementAmount(invoice, balance = false) {
  const value = amount(invoice, balance);
  return value ? display(value) : null;
}
export function outstandingFees(invoices) {
  if (!invoices.length) return "—";
  const totals = new Map();
  for (const invoice of invoices.filter((i) => !closed(i))) {
    const v = amount(invoice, true);
    if (!v?.currency) return "Balance unavailable";
    const a = totals.get(v.currency);
    if (!a) {
      totals.set(v.currency, v);
      continue;
    }
    const scale = Math.max(a.scale, v.scale);
    totals.set(v.currency, {
      currency: v.currency,
      scale,
      units:
        a.units * 10n ** BigInt(scale - a.scale) +
        v.units * 10n ** BigInt(scale - v.scale),
    });
  }
  return (
    [...totals.keys()]
      .sort()
      .map((c) => display(totals.get(c)))
      .join("\n") || "Nothing due"
  );
}
