import type { APIRoute } from 'astro';
import { priceCartWithCoupon } from '../../lib/coupons';

export const prerender = false;

// Display-only check for the /cart/ promo field. The charge itself is re-priced from
// scratch in create-authorize-session.ts, so nothing returned here is trusted later.
export const POST: APIRoute = async ({ request }) => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ valid: false, error: 'Bad request.' }, 400);
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return json({ valid: false, error: 'Your cart is empty.' }, 400);
  }

  try {
    const result = await priceCartWithCoupon(String(body.code || ''), body.items, body.email);
    if (!result.valid) return json(result, 200);
    return json({
      valid: true,
      code: result.code,
      description: result.description,
      discountCents: result.discountCents,
    });
  } catch (err) {
    console.error('validate-coupon failed', err);
    return json({ valid: false, error: 'Could not check that code. Try again.' }, 500);
  }
};
