// Which direct payments belong on a voucher's printout. A direct payment is the customer's, not one
// voucher's, so it goes under the latest voucher entered before it (same order rule as paidLater.js:
// when it was typed in, ties by id; vouchers first). Display only, nothing is saved.

const dayOf = (s) => {
  const parts = String(s || '').split('-');
  return parts.length === 3 ? new Date(`${parts[2]}-${parts[1]}-${parts[0]}`).getTime() : NaN;
};
const enteredAt = (row, dateField) => {
  const t = Date.parse(row.created_at);
  return Number.isNaN(t) ? dayOf(row[dateField]) : t;
};
const idNum = (row) => (typeof row.id === 'number' ? row.id : Number.MAX_SAFE_INTEGER);

const timeline = (vouchers, payments) => [
  ...vouchers.map((row) => ({ kind: 'v', row, at: enteredAt(row, 'voucher_date') })),
  ...payments.map((row) => ({ kind: 'p', row, at: enteredAt(row, 'payment_date') })),
].sort((a, b) => (a.at - b.at) || (a.kind === b.kind ? idNum(a.row) - idNum(b.row) : a.kind === 'v' ? -1 : 1));

// Payments that follow `voucher` before the customer's next voucher. With `upTo`, stop at that payment.
export const paymentsAfterVoucher = (voucher, vouchers, payments, upTo = null) => {
  const ev = timeline(vouchers, payments);
  const start = ev.findIndex((e) => e.kind === 'v' && e.row.id === voucher.id);
  if (start < 0) return [];
  const out = [];
  for (let i = start + 1; i < ev.length && ev[i].kind === 'p'; i += 1) {
    out.push(ev[i].row);
    if (upTo && ev[i].row.id === upTo.id) break;
  }
  return upTo && !out.some((x) => x.id === upTo.id) ? [] : out;
};

// The voucher a payment is printed under (latest voucher before it), or null when there is none.
export const voucherForPayment = (payment, vouchers, payments) => {
  const ev = timeline(vouchers, payments);
  const at = ev.findIndex((e) => e.kind === 'p' && e.row.id === payment.id);
  for (let i = at - 1; i >= 0; i -= 1) if (ev[i].kind === 'v') return ev[i].row;
  return null;
};

// For History ordering inside one day: a payment sits right after the voucher it follows (entry order).
export const sameDayOrder = (a, b) => {
  const at = enteredAt(a, a.type === 'voucher' ? 'voucher_date' : 'payment_date');
  const bt = enteredAt(b, b.type === 'voucher' ? 'voucher_date' : 'payment_date');
  return (at - bt) || (a.type === b.type ? idNum(a) - idNum(b) : a.type === 'voucher' ? -1 : 1);
};
