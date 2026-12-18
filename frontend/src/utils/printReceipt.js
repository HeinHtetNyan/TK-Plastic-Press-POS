// A5 voucher -> PDF -> hand-off to the printer app (Android) or download (browser).
// The page background is the shop's own artwork (src/assets/voucher-template.jpg, A5 at
// 300 dpi = 1748 x 2480 px); the voucher details are written into its boxes at exact
// positions. It NEVER prints core weight, damage, cost or profit, nor the voucher note.
import templateUrl from '../assets/voucher-template.jpg';

const W = 1748;
const H = 2480;
const FONT = "'Noto Sans Myanmar','Padauk','Myanmar Text',Roboto,Arial,sans-serif";

// Positions measured on the template (pixels).
const POS = {
  voucherNo: { right: 1655, y: 135 }, // free corner of the grey header (the artwork has no number field); y 175 -> 135 so it clears the right-hand "TK" badge
  name: { x: 240, y: 784, maxW: 880 },
  date: { x: 1306, y: 784, maxW: 360 },
  rows: { top: 933, h: 89, count: 13 },
  cols: [
    { x: 80, w: 615, align: 'left' }, // အမည် (item)
    { x: 695, w: 222, align: 'center' }, // ပေါင်ချိန် (weight)
    { x: 917, w: 279, align: 'right' }, // နှုန်း (rate)
    { x: 1196, w: 476, align: 'right' }, // သင့်ငွေ (amount)
  ],
  boxes: { right: 1648, ys: [2166, 2268, 2370] }, // စုစုပေါင်း / ပေးငွေ / ကျန်ငွေ baselines
};

const T = {
  discount: 'လျှော့ငွေ',
  extra: 'ထပ်ဆောင်းစရိတ်',
  previous: 'ယခင်ကျန်ငွေ',
  payment: 'ငွေပေးချေမှု',
  thisVoucher: 'ဤဘောက်ချာ',
  paid: 'ပေးငွေ',
  left: 'ကျန်ငွေ',
};
// How the customer paid, as written on paper (cash and bank in Burmese, KBZPAY as the shop writes it).
const METHOD_WORD = { CASH: 'ငွေသား', KBZPAY: 'KBZPAY', BANK_TRANSFER: 'ဘဏ်လွှဲ' };
const methodWord = (m) => METHOD_WORD[m] || String(m || '');

// Whole kyat when it is whole, otherwise up to 2 decimals (the history sheet shows 5,135,494.8, so the paper does too).
const money = (n) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const lbfmt = (n) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

// Rows like the paper book: each item = one line for the plastic and one line for the
// print colour (when it has a price or a name); extra charge and discount as lines.
// Direct payments are NOT table rows; they are written beside the ပေးငွေ box (see paymentPieces).
export function receiptRows(voucher) {
  const rows = [];
  (voucher.items || []).forEach((it) => {
    const lb = Number(it.lb) || 0;
    const pp = Number(it.plastic_price) || 0;
    const cp = Number(it.color_price) || 0;
    const size = [it.plastic_size, it.gate].filter(Boolean).join(' ');
    rows.push({ d: [size, it.color].filter(Boolean).join(' '), w: lbfmt(lb) + ' lb', r: money(pp), a: money(lb * pp) });
    if (cp > 0 || it.print_color) {
      rows.push({ d: [it.plastic_size, it.print_color].filter(Boolean).join(' '), w: lbfmt(lb) + ' lb', r: money(cp), a: money(lb * cp) });
    }
  });
  const extra = Number(voucher.extra_charge_amount) || 0;
  const disc = Number(voucher.discount_amount) || 0;
  if (extra > 0) rows.push({ d: voucher.extra_charge_note || T.extra, w: '', r: '', a: money(extra) });
  if (disc > 0) rows.push({ d: T.discount, w: '', r: '', a: '-' + money(disc) });
  return rows;
}

// Pieces written left of the ပေးငွေ box, one list per payment: date, then how the customer paid with the
// amount of each method (a split lists every method), then any discount.
function paymentPieces(payments) {
  return (payments || []).map((p) => {
    const sp = p.payment_splits && p.payment_splits.length > 1
      ? p.payment_splits
      : [{ method: p.payment_method, amount: p.amount_paid }];
    const pieces = sp.map((x) => `${methodWord(x.method)} ${money(x.amount)}`);
    const pd = Number(p.discount_amount) || 0;
    if (pd > 0) pieces.push(`${T.discount} ${money(pd)}`);
    return { head: payments.length > 1 ? String(p.payment_date || '') : `${T.payment}  ${p.payment_date || ''}`, pieces, one: payments.length > 1 };
  });
}

let templatePromise = null;
function loadTemplate() {
  if (!templatePromise) {
    templatePromise = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => { templatePromise = null; reject(new Error('voucher template failed to load')); };
      img.src = templateUrl;
    });
  }
  return templatePromise;
}

// Draw text that is shrunk (down to a minimum) until it fits maxW.
function text(ctx, str, x, y, { size = 44, bold = false, align = 'left', maxW = 9999, min = 24 } = {}) {
  const s = String(str ?? '');
  if (!s) return;
  let px = size;
  const set = () => { ctx.font = `${bold ? '700 ' : '400 '}${px}px ${FONT}`; };
  set();
  while (px > min && ctx.measureText(s).width > maxW) { px -= 2; set(); }
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function drawPage(ctx, tpl, voucher, customerName, rows, isLast, payments = []) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(tpl, 0, 0, W, H);
  ctx.fillStyle = '#000000';

  text(ctx, voucher.voucher_number, POS.voucherNo.right, POS.voucherNo.y, { size: 60, bold: true, align: 'right', maxW: 300 });
  text(ctx, customerName, POS.name.x, POS.name.y, { size: 50, bold: true, maxW: POS.name.maxW });
  text(ctx, voucher.voucher_date, POS.date.x, POS.date.y, { size: 50, bold: true, maxW: POS.date.maxW });

  rows.forEach((r, i) => {
    const y = POS.rows.top + i * POS.rows.h + 60;
    const cells = [r.d, r.w, r.r, r.a];
    cells.forEach((v, c) => {
      const col = POS.cols[c];
      const pad = 16;
      const x = col.align === 'left' ? col.x + pad : col.align === 'center' ? col.x + col.w / 2 : col.x + col.w - pad;
      text(ctx, v, x, y, { size: 46, bold: c === 3, align: col.align, maxW: col.w - pad * 2 });
    });
  });

  if (isLast) {
    const extra = Number(voucher.extra_charge_amount) || 0;
    const disc = Number(voucher.discount_amount) || 0;
    const total = (Number(voucher.items_total) || 0) + extra - disc;
    const later = (payments || []).reduce((a, p) => a + (Number(p.amount_paid) || 0) + (Number(p.discount_amount) || 0), 0);
    const paid = (Number(voucher.paid_amount) || 0) + later;
    const prev = Number(voucher.previous_balance) || 0;
    // With an older balance the ကျန်ငွေ box is what the customer owes in all (previous + this voucher - paid),
    // and the line under the table shows how it adds up.
    const left = prev !== 0 ? prev + total - paid : total - paid;
    [total, paid, left].forEach((v, i) => {
      text(ctx, money(v), POS.boxes.right, POS.boxes.ys[i], { size: 60, bold: true, align: 'right', maxW: 440 });
    });
    const hasPay = (payments || []).length > 0;
    const hasDetail = prev !== 0;
    if (hasPay || hasDetail) {
      // Room on the left: wipe the template's ရမည့်နေ့ + လက်မှတ် lines, then copy the လက်မှတ် artwork
      // back unchanged, a little lower (same design and font, it is the template's own picture).
      const drop = hasDetail && hasPay ? 52 : 36;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(70, 2100, 840, 200);
      ctx.drawImage(tpl, 200, 2232, 560, 66, 200, 2232 + drop, 560, 66);
      ctx.fillStyle = '#000000';
    }
    if (hasDetail) {
      // How the ကျန်ငွေ box adds up, on two lines.
      text(ctx, `${T.previous} ${money(prev)} + ${T.thisVoucher} ${money(total)}`, 80, 2132, { size: 32, bold: true, maxW: 830, min: 24 });
      text(ctx, `- ${T.paid} ${money(paid)} = ${T.left} ${money(left)}`, 80, 2178, { size: 32, bold: true, maxW: 830, min: 24 });
    }
    if (hasPay) {
      ctx.font = `700 38px ${FONT}`;
      const lines = [];
      paymentPieces(payments).forEach(({ head, pieces, one }) => {
        let line = head;
        pieces.forEach((pc, i) => {
          const next = `${line}${i === 0 ? '  ' : ' + '}${pc}`;
          if (!one && ctx.measureText(next).width > 820 && line !== head) { lines.push(line); line = pc; } else line = next;
        });
        lines.push(line);
      });
      const y0 = hasDetail ? 2228 : 2180;
      const step = hasDetail ? 46 : 52;
      lines.slice(-2).forEach((ln, i) => text(ctx, ln, 80, y0 + i * step, { size: hasDetail ? 36 : 38, bold: true, maxW: 820, min: 24 }));
    }
  }
}

// Returns { base64, blob, pages } of an exact A5 PDF (13 rows per page, totals on the last page).
export async function buildReceiptPdf(voucher, customerName, payments = []) {
  const [{ jsPDF }, tpl] = await Promise.all([import('jspdf'), loadTemplate()]);
  const rows = receiptRows(voucher);
  const per = POS.rows.count;
  const chunks = [];
  for (let i = 0; i < Math.max(rows.length, 1); i += per) chunks.push(rows.slice(i, i + per));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const pdf = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'portrait', compress: true });
  chunks.forEach((chunk, i) => {
    if (i > 0) pdf.addPage('a5', 'portrait');
    drawPage(ctx, tpl, voucher, customerName, chunk, i === chunks.length - 1, payments);
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 148, 210);
  });
  const dataUri = pdf.output('datauristring');
  return { base64: dataUri.split(',')[1], blob: pdf.output('blob'), canvas, pages: chunks.length };
}

// Android app exposes window.TKAndroid.sharePdf(base64, fileName); a browser just downloads.
export async function printVoucher(voucher, customerName, payments = []) {
  const safe = String(voucher.voucher_number || 'voucher').replace(/[^\w.-]+/g, '_');
  const fileName = `TK-voucher-${safe}.pdf`;
  const { base64, blob } = await buildReceiptPdf(voucher, customerName, payments);
  if (window.TKAndroid && typeof window.TKAndroid.sharePdf === 'function') {
    window.TKAndroid.sharePdf(base64, fileName);
    return 'android';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'download';
}
