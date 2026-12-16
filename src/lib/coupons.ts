// Coupons live in GoHighLevel (Payments > Coupons) — GHL is the source of truth.
// This file is the only place that reads them, prices a cart against one, and checks
// whether a customer already used it. Both /api/validate-coupon (display) and
// /api/create-authorize-session (the real charge) call priceCartWithCoupon(), so the
// number the customer sees and the number Authorize.net charges can't disagree.
//
// Rules (agreed 2026-12-16):
//  - discount applies only to cart lines whose product is in the coupon's productIds
//  - percentage: that % off every eligible unit
//  - amount:     that many dollars off ONE eligible unit, once per order (capped at the unit's price)
//  - once per customer follows the coupon's GHL `limitPerCustomer` flag (1 = once). GHL only
//    enforces that on its own checkout, so we enforce it for ours, matched by email. A
//    redemption is recorded as a GHL contact tag by the webhook.
import products from '../data/products.json';

export interface CartLineInput {
  slug: string;
  quantity: number;
  variantOptionId?: string;
  variantName?: string;
}

export interface PricedLine {
  slug: string;
  productId: string;
  name: string;
  variantOptionId?: string;
  variantName?: string;
  quantity: number;
  unitCents: number; // after discount
  listUnitCents: number; // before discount
}

interface GhlCoupon {
  name: string;
  code: string;
  discountType: 'percentage' | 'amount';
  discountValue: number;
  productIds?: string[];
  usageLimit?: number;
  usageCount?: number;
  limitPerCustomer?: number; // 1 = once per customer (GHL setting; we enforce it for our own checkout)
  startDate?: string;
  endDate?: string;
  status: string;
}

export type CouponResult =
  | {
      valid: true;
      code: string;
      description: string;
      discountCents: number;
      subtotalCents: number;
      lines: PricedLine[];
    }
  | { valid: false; error: string; needsEmail?: boolean };

const API_BASE = () => import.meta.env.GHL_API_BASE || 'https://services.leadconnectorhq.com';
const ghlHeaders = () => ({
  Authorization: `Bearer ${import.meta.env.PIT_TOKEN}`,
  Version: '2021-07-28',
  Accept: 'application/json',
});

// --- GHL coupon list, cached so a cart edit doesn't hit GHL every time ---------------
const CACHE_MS = 5 * 60 * 1000;
// A code that isn't in the cache may be one Andrew just created in GHL, so a miss re-reads
// the list — but at most once per MISS_REFRESH_MS, so guessed codes can't hammer GHL.
const MISS_REFRESH_MS = 20 * 1000;
let cache: { at: number; coupons: GhlCoupon[] } | null = null;

async function listCoupons(force = false): Promise<GhlCoupon[]> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.coupons;
  const url = `${API_BASE()}/payments/coupon/list?altId=${import.meta.env.LOCATION_ID}&altType=location&limit=100&offset=0`;
  const res = await fetch(url, { headers: ghlHeaders() });
  if (!res.ok) throw new Error(`GHL coupon list failed: ${res.status}`);
  const data = await res.json();
  cache = { at: Date.now(), coupons: data.data || [] };
  return cache.coupons;
}

// --- Carrying the coupon from checkout to the webhook -------------------------------------
// The session endpoint puts this in Authorize.net's order.description; the webhook reads it back
// from getTransactionDetails. One format, defined here, so the two sides can't drift.
export function couponMarker(code: string, discountCents: number): string {
  return `Promo ${code} (-${dollars(discountCents)})`;
}
export function parseCouponMarker(description: unknown): { code: string; discountCents: number } | null {
  const m = /^Promo (\S+) \(-\$(\d+)\.(\d{2})\)$/.exec(String(description || '').trim());
  return m ? { code: m[1], discountCents: Number(m[2]) * 100 + Number(m[3]) } : null;
}

// --- Once per customer -----------------------------------------------------------------
// The webhook adds this tag to the contact after a paid order (see authorize-webhook.ts).
export const redeemedTag = (code: string) => `coupon-used:${code.toLowerCase()}`;

async function hasRedeemed(email: string, code: string): Promise<boolean> {
  const url = `${API_BASE()}/contacts/?locationId=${import.meta.env.LOCATION_ID}&query=${encodeURIComponent(email)}&limit=10`;
  const res = await fetch(url, { headers: ghlHeaders() });
  if (!res.ok) throw new Error(`GHL contact lookup failed: ${res.status}`);
  const data = await res.json();
  const tag = redeemedTag(code);
  return (data.contacts || []).some(
    (c: any) => String(c.email || '').toLowerCase() === email.toLowerCase() && (c.tags || []).map((t: string) => t.toLowerCase()).includes(tag)
  );
}

// --- Pricing ---------------------------------------------------------------------------
// Prices always come from our own product data, never from the client.
export function priceLines(items: CartLineInput[]): PricedLine[] {
  return items.map((item) => {
    const product = products.find((p) => p.slug === item.slug);
    if (!product || product.price === null) throw new Error(`Unknown or unavailable product: ${item.slug}`);
    let price = product.price;
    let variantName: string | undefined;
    if (item.variantOptionId) {
      const variant = product.variants?.find((v) => v.optionId === item.variantOptionId);
      if (variant) {
        price = variant.price;
        variantName = variant.name;
      }
    }
    const cents = Math.round(price * 100);
    return {
      slug: product.slug,
      productId: product.id,
      name: product.name,
      variantOptionId: item.variantOptionId,
      variantName,
      quantity: Math.max(1, Math.floor(item.quantity)),
      unitCents: cents,
      listUnitCents: cents,
    };
  });
}

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export async function priceCartWithCoupon(rawCode: string, items: CartLineInput[], email?: string): Promise<CouponResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { valid: false, error: 'Enter a promo code.' };

  let coupons: GhlCoupon[];
  try {
    coupons = await listCoupons();
  } catch (err) {
    console.error('coupon lookup failed', err);
    return { valid: false, error: 'We could not check promo codes right now. Try again in a minute.' };
  }

  let coupon = coupons.find((c) => c.code.toUpperCase() === code);
  if (!coupon && cache && Date.now() - cache.at > MISS_REFRESH_MS) {
    try {
      coupon = (await listCoupons(true)).find((c) => c.code.toUpperCase() === code);
    } catch (err) {
      console.error('coupon refresh failed', err);
    }
  }
  if (!coupon || coupon.status !== 'active') return { valid: false, error: 'That promo code is not valid.' };

  const now = Date.now();
  if (coupon.startDate && Date.parse(coupon.startDate) > now) return { valid: false, error: 'That promo code is not active yet.' };
  if (coupon.endDate && Date.parse(coupon.endDate) < now) return { valid: false, error: 'That promo code has expired.' };
  if (coupon.usageLimit && (coupon.usageCount ?? 0) >= coupon.usageLimit) {
    return { valid: false, error: 'That promo code has been fully redeemed.' };
  }

  const lines = priceLines(items);
  const subtotalCents = lines.reduce((s, l) => s + l.listUnitCents * l.quantity, 0);

  // Empty productIds is treated as "all products" (still to be confirmed in GHL).
  const allowed = coupon.productIds?.length ? coupon.productIds : null;
  const eligible = (l: PricedLine) => !allowed || allowed.includes(l.productId);
  if (!lines.some(eligible)) {
    const names = [...new Set(products.filter((p) => allowed?.includes(p.id)).map((p) => p.name))];
    return { valid: false, error: `${code} only applies to: ${names.join(', ') || 'specific products'}. Add one to your cart.` };
  }

  // Once-per-customer coupons need an email to check against; others don't ask for one.
  if (coupon.limitPerCustomer === 1) {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) return { valid: false, needsEmail: true, error: 'Enter your email so we can confirm this code is available to you.' };
    try {
      if (await hasRedeemed(cleanEmail, coupon.code)) return { valid: false, error: 'This promo code has already been used with that email.' };
    } catch (err) {
      console.error('redemption check failed', err);
      return { valid: false, error: 'We could not check promo codes right now. Try again in a minute.' };
    }
  }

  // Build the discounted lines.
  let out: PricedLine[] = [];
  if (coupon.discountType === 'percentage') {
    out = lines.map((l) =>
      eligible(l) ? { ...l, unitCents: l.listUnitCents - Math.round((l.listUnitCents * coupon.discountValue) / 100) } : l
    );
  } else {
    // Fixed amount: once per order, on a single unit — the priciest eligible one.
    const target = lines.filter(eligible).reduce((a, b) => (b.listUnitCents > a.listUnitCents ? b : a));
    const off = Math.min(Math.round(coupon.discountValue * 100), target.listUnitCents);
    for (const l of lines) {
      if (l !== target) {
        out.push(l);
      } else if (l.quantity === 1) {
        out.push({ ...l, unitCents: l.listUnitCents - off });
      } else {
        // split so exactly one unit carries the discount
        out.push({ ...l, quantity: l.quantity - 1 }, { ...l, quantity: 1, unitCents: l.listUnitCents - off });
      }
    }
  }

  const discountCents = out.reduce((s, l) => s + (l.listUnitCents - l.unitCents) * l.quantity, 0);
  const description =
    coupon.discountType === 'percentage'
      ? `${coupon.discountValue}% off eligible items (-${dollars(discountCents)})`
      : `${dollars(Math.round(coupon.discountValue * 100))} off one eligible item (-${dollars(discountCents)})`;

  return { valid: true, code: coupon.code, description, discountCents, subtotalCents, lines: out };
}
