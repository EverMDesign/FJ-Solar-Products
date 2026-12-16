# Coupons

Promo codes on the FJ Solar store. **GoHighLevel (GHL) is the source of truth**: Andrew creates and edits coupons in GHL (Payments > Coupons) and the site reads them live. There is no coupon database, admin page or hardcoded code list in this project.

Last updated 2026-12-16 (webhook step added). Status of each part is marked **Built**, **Planned** or **Untested** so nobody assumes more than exists.

> Client-facing version (how Andrew creates coupons and what each GHL setting does): [`coupons-client-guide.md`](./coupons-client-guide.md). Keep it in sync when behavior changes.

> Replaces the earlier custom-KV design (`/admin/coupons`, `usageCount` in our own store). That plan was dropped when we confirmed GHL coupons can be limited to products. `ghl-coupon-integration-plan.md` is the older, partly wrong GHL plan and is superseded by this file.

---

## 1. What customers see (Built)

> **Temporarily hidden.** Until the first real coupon order is verified, the promo box only shows on `/cart/?promo=1` (remembered for that tab). To launch, delete the flag block near the top of the `<script>` in `cart.astro` and the `hidden` class on `#coupon-section`.

On `/cart/` the totals box has a **Promo code** field under the Total row.

1. Customer types a code and clicks **Apply**.
2. If the coupon is once-per-customer, an **email** field appears and the customer enters their email (see section 4).
3. On success: a green chip shows `CODE applied` plus a description, a green **Discount (CODE)** line appears between Subtotal and Shipping, and the Total drops. **Remove** undoes it.
4. On failure: a red message under the field says why (see section 7).
5. The coupon is re-checked every time the cart changes (quantity, remove). If it no longer qualifies it is dropped with a message.
6. The code and email are kept in `sessionStorage` (`fj-applied-coupon`) so a reload or coming back from checkout keeps them. They are handed to checkout inside `fj-checkout-session` as `couponCode` and `email`.

The cart's numbers are **display only**. The real charge is recalculated on the server (section 5).

Files: `src/pages/cart.astro` (UI and script), `src/pages/checkout.astro` (forwards `couponCode` + `email`).

---

## 2. Where coupons come from (Built)

`src/lib/coupons.ts` calls GHL:

```
GET {GHL_API_BASE}/payments/coupon/list?altId={LOCATION_ID}&altType=location&limit=100&offset=0
Headers: Authorization: Bearer {PIT_TOKEN}, Version: 2021-07-28
```

Fields the site uses from each GHL coupon:

| GHL field | How the site uses it |
|---|---|
| `code` | Matched case-insensitively against what the customer typed |
| `status` | Must be `active` |
| `startDate` / `endDate` | Not valid before the start or after the end |
| `usageLimit` / `usageCount` | If a limit is set and the count has reached it, "fully redeemed" |
| `discountType` | `percentage` or `amount` (see section 3) |
| `discountValue` | The percent, or the dollars |
| `productIds` | The only products that get the discount. Empty is treated as "all products" (**Untested**, confirm with a throwaway coupon) |
| `limitPerCustomer` | `1` = once per customer (section 4). `0` = no per-customer limit |
| `applyToFuturePayments` and other recurring fields | Ignored (all products are one-time) |

Fields never read: `name`, `userId`, `altId`, etc.

### Freshness: no sync or rebuild needed

- The coupon list is cached in server memory for **5 minutes**.
- A code the site does **not** recognise re-reads the list (at most once per 20 seconds, so guessing codes can't hammer GHL). A brand-new coupon therefore works right away.
- **Editing** an existing coupon (pause, change end date, change the percent) can take up to 5 minutes to show.
- The **Sync Now / Update Website Now** button (`/banner-ctrl-9f3k7q2z`, `src/pages/api/sync.ts`) only reruns the product sync (`products.json`) and redeploys. It is not involved in coupons, and coupons do not need it.
- One link to products: a coupon's `productIds` are matched against `id` in `src/data/products.json`. A coupon for a product that is new in GHL works once that product has synced, which is also when the product appears on the site.

### Credentials

Uses `PIT_TOKEN`, `LOCATION_ID`, `GHL_API_BASE` (same as the webhook). **Local dev gotcha:** `.env.local` holds a redacted placeholder `PIT_TOKEN` that overrides the real one in `.env`, so GHL calls return 401 locally. Fix the token in `.env.local`, or start the dev server with the `.env` values exported.

---

## 3. How the discount is calculated (Built)

All money is handled in integer cents. Prices always come from `products.json` on the server, never from the browser.

Only cart lines whose product is in the coupon's `productIds` are eligible. If none are in the cart the code is rejected and the message names the products it applies to.

| Type | Rule | Example |
|---|---|---|
| `percentage` | That percent off **every eligible unit**, rounded to the cent per unit | `2MHLU5M`, 5% off Onboard Generators. 2 units at $269 each: $13.45 off each, **-$26.90** |
| `amount` | That many dollars off **one eligible unit, once per order**, capped at that unit's price. If several eligible lines, the priciest unit gets it | `FANDIS`, $50 off one Fan Kit ($69.99). 2 kits: -$50.00 total (one kit at $19.99, the other $69.99) |

Rules that follow from this:
- Non-eligible items in the same cart are never discounted.
- A discount can't push a unit below $0.
- One coupon per order. Stacking is not supported.
- Tax is calculated on the **discounted** subtotal (Florida only, see `src/lib/tax.ts`). Shipping is not discounted.

For `amount` coupons with quantity above 1, the line is split into two Authorize.net line items so exactly one unit carries the discount.

---

## 4. Once per customer (Built, verified on a real order 2026-12-16)

GHL's `limitPerCustomer` flag drives it, per coupon:

- `limitPerCustomer = 1`: the customer must give an email, and the site checks whether that email has already redeemed this code.
- `limitPerCustomer = 0`: no email asked, no check.

**Why we enforce it ourselves:** GHL only enforces its limit and increments `usageCount` for payments taken through GHL's own checkout. Our orders go through Authorize.net, so GHL never sees them.

**How a redemption is remembered (Built, verified):** after a paid order the webhook adds the tag `coupon-used:<code lowercase>` (for example `coupon-used:fandis`) to the customer's GHL contact. The check (**Built**) looks up the contact by email and refuses the code if that tag is present.

> **Verified 2026-12-16** with a real `FANDIS` order (transaction later voided): the contact got the tag, and a second attempt with the same email was refused on the live site.

Known limits of an email-based rule:
- A customer using a different email can use the code again. There are no customer accounts yet. (Clerk accounts are on `TODO.md` and would tighten this.)
- Two orders placed at the same moment with the same email can both pass, since the tag is written after payment.
- Email is compared lowercased and trimmed. `Name+tag@gmail.com` variants count as different emails.

To keep the customer from changing the email after it was checked, when a coupon with an email is applied the session sends it to Authorize.net as `customer.email` and **hides the email field** on the hosted payment page.

---

## 5. Checkout: where the real discount happens (Built)

`POST /api/create-authorize-session` (`src/pages/api/create-authorize-session.ts`):

1. Receives `items`, `shippingCents`, `address`, and optionally `couponCode` and `email`.
2. If there is a code, calls `priceCartWithCoupon()` itself and **ignores any discount number from the browser**. If the code fails here (expired a minute ago, email already used), checkout returns an error and no payment page is created.
3. Builds the Authorize.net line items from the discounted unit prices, so the hosted page's order summary shows the final prices.
4. Computes tax on the discounted subtotal, then the total.
5. Returns the token plus `couponCode` and `discountCents`.

Authorize.net never receives the coupon code, only discounted prices. Its receipt therefore shows the lower price, not "FANDIS applied". This was a deliberate choice: the coupon is recorded in our own systems instead (section 6).

`POST /api/validate-coupon` (`src/pages/api/validate-coupon.ts`) is what the cart's Apply button calls. It uses the same function, so the displayed discount and the charged discount cannot disagree.

### validate-coupon contract

Request: `{ code, email?, items: [{ slug, variantOptionId?, quantity }] }`

Responses (HTTP 200 unless the request itself is malformed):
- `{ valid: true, code, description, discountCents }`
- `{ valid: false, error }`
- `{ valid: false, needsEmail: true, error }` (UI then reveals the email field)

---

## 6. After payment: recording the coupon (Built, verified on a real order 2026-12-16)

**How the code reaches the webhook.** The webhook only sees what Authorize.net's `getTransactionDetails` returns. So `create-authorize-session.ts` sets the transaction's `order.description` to a marker like `Promo FANDIS (-$50.00)` (format defined once in `couponMarker()` / `parseCouponMarker()` in `src/lib/coupons.ts`, so both sides agree). Authorize.net accepts it, shows it to the customer on the hosted page's Order Details as "Description", and returns it from `getTransactionDetails` (all verified on a real order, 2026-12-16). The marker is only sent when a coupon applied.

`src/pages/api/authorize-webhook.ts` then, when it finds a marker in `transaction.order.description`:

1. **Tags the GHL contact** `coupon-used:<code lowercase>` (`POST /contacts/{id}/tags`). This is what makes section 4 work. The contact is the one upserted from the order's email, which is the same email the cart checked.
2. **Adds a `Coupon: CODE (-$X.XX)` line** to the GHL order note, under Subtotal. (Subtotal in that note is already the discounted subtotal.)
3. **Adds `internal_notes` to the ShipStation shipment**: `Coupon FANDIS applied: -$50.00 (item prices below are what the customer paid).` ShipStation's create-shipments request accepts `internal_notes` ([docs](https://docs.shipstation.com/openapi/shipments/create_shipments)); there is also an [update-internal-notes](https://docs.shipstation.com/apis/openapi/shipments/update_shipment_internal_notes.md) endpoint if we ever need to set it after the fact.
4. **Sends the price paid per item** to ShipStation (`unit_price` now comes from the transaction's line item, not the list price). `amount_paid` was already the real total, so the order now reconciles. `insured_value` still uses list price on purpose.

5. **Writes the coupon into the order emails** through the contact field `Order Coupon Row` (`contact.order_coupon_row`, id `YS7A3uphO3pglz07BmGM`, created 2026-12-16). The value is a ready-made table row (`Coupon (CODE)` / `-$50.00`) when a coupon was used, and **blank on every other order**, so a repeat customer's old coupon can't leak into a later email (verified: GHL clears the field on a blank write). Merge tags can't do "show only if set", which is why the row itself is the value. Both order emails need `{{contact.order_coupon_row}}` between the Subtotal and Shipping rows: `Email_Templates/new-order-alert.html` and `order-thank-you.html` have it, but **the live templates in GHL are hand-edited copies and must get the same line pasted in** (GHL's template editor, HTML/code view).

Not done: GHL's own `usageCount` is not incremented (our orders never pass through GHL checkout and the update call is untested). If a coupon uses `usageLimit`, **it will not count our orders**, so don't rely on `usageLimit` yet.

If the marker is ever missing or unreadable, the order still processes normally but nothing is tagged or noted, and once-per-customer would silently stop working for that order.

---

## 7. Customer-facing messages

| Situation | Message |
|---|---|
| Unknown, paused or typo'd code | That promo code is not valid. |
| Before start date | That promo code is not active yet. |
| After end date | That promo code has expired. |
| `usageLimit` reached | That promo code has been fully redeemed. |
| No eligible product in cart | `CODE` only applies to: *product names*. Add one to your cart. |
| Once-per-customer code, no email yet | Enter your email so we can confirm this code is available to you. |
| Email already redeemed it | This promo code has already been used with that email. |
| GHL unreachable | We could not check promo codes right now. Try again in a minute. |

If GHL is down, codes fail closed (rejected). Normal checkout without a code is unaffected.

---

## 8. Current coupons (2026-12-16, for reference only; GHL is the truth)

| Code | Discount | Applies to | Once per customer |
|---|---|---|---|
| `FANDIS` | $50 off one unit per order | External Fan Kit (`6ab165f5c21f7bc9a548c123`) | Yes |
| `2MHLU5M` | 5% off | Onboard Generators (`6ab165ec791299e19f54c8e8`) | No (GHL `limitPerCustomer` is 0) |

Both were created as test coupons.

---

## 9. How Andrew manages coupons

1. In GHL go to Payments > Coupons and create or edit one.
2. Set the code, discount type and value, start date and optional end date.
3. Select the product(s) it applies to. For once-per-customer, set the per-customer limit to 1.
4. That's it. No Sync Now. New codes work within about 20 seconds, edits within 5 minutes.

To switch a code off: set it inactive (or give it an end date) in GHL.

---

## 10. Testing

Read-only checks that need no payment (dev server with the real `PIT_TOKEN` exported):

```bash
curl -s -X POST localhost:4321/api/validate-coupon -H 'Content-Type: application/json' \
  -d '{"code":"FANDIS","email":"someone@example.com","items":[{"slug":"victron-multiplus-ii-external-fan-kit","quantity":2}]}'
```

Verified 2026-12-16 against live GHL:
- `FANDIS` with no email asks for one; with an email returns `discountCents: 5000`.
- `FANDIS` with only generators in the cart is rejected, naming the Fan Kit.
- `2MHLU5M` with 2 generators returns `discountCents: 2690` and needs no email.
- A bogus code is rejected.
- Session endpoint: 2 Fan Kits total $149.98 without the code and $99.98 with `FANDIS` (shipping $10, no tax). Authorize.net accepted the `customer.email` field and returned a token (no charge made).

Verified on a real order (2026-12-16, 2 Fan Kits with `FANDIS`, authorized $102.47, then voided):
- Hosted page showed the promo description and two split line items ($69.99 and $19.99), with the email field hidden and prefilled
- `getTransactionDetails` returns `order.description` and `customer.email`
- GHL contact got the `coupon-used:fandis` tag and the order note has the `Coupon:` line
- ShipStation shipment has the internal note and the paid item prices; `amount_paid` was the real total
- A repeat with the same email is refused; a different email is accepted (known limit)

Still to test:
- [ ] Empty `productIds` really means all products
- [ ] Percentage coupon with a rounding edge (odd cents) on a multi-quantity line
- [ ] Mobile layout of the promo box and email field
- [ ] A coupon with a state-taxed (Florida) address, to see the tax on the discounted subtotal in a real charge

---

## 11. File map

| File | Role |
|---|---|
| `src/lib/coupons.ts` | GHL fetch + cache, validation, eligibility, discount math, redemption check |
| `src/pages/api/validate-coupon.ts` | Cart display endpoint |
| `src/pages/api/create-authorize-session.ts` | Authoritative re-pricing at checkout |
| `src/pages/cart.astro` | Promo UI, totals, passes code + email to checkout |
| `src/pages/checkout.astro` | Forwards `couponCode` + `email` to the session endpoint |
| `src/pages/api/authorize-webhook.ts` | Reads the marker; tags the contact, adds GHL note line + ShipStation `internal_notes` |

---

## 12. Operations

**Let a customer reuse a once-per-customer code:** remove the contact's `coupon-used:<code lowercase>` tag in EverReach. The next check passes.

**Launch coupons to all customers:** the promo box is hidden unless the cart URL has `?promo=1` (remembered per tab in `sessionStorage` `fj-promo`). To launch, delete the flag block near the top of the cart `<script>` in `src/pages/cart.astro` (the `fj-promo` lines and the `promoEnabled` gate on restoring a saved coupon) and remove the `hidden` class from `#coupon-section`. Then push to `main`.

**Emails need the live GHL templates updated.** The templates in `Email_Templates/` are repo copies; the live ones in GHL are separate. They need `{{contact.order_coupon_row}}` (above the Shipping row) and `{{contact.order_billing_zip}}`, plus the dark-mode `<style>` additions. Fields written by the webhook on every order: `Order Coupon Row` (`YS7A3uphO3pglz07BmGM`) and `Order Billing Zip` (`BUut5FpeNU3E4dgPU2bO`); see `custom-fields-system.md`.

**If a coupon order is missing its tag or note:** the webhook reads the coupon from Authorize.net `transaction.order.description` (`Promo CODE (-$X.XX)`). Check the Vercel logs for `/api/authorize-webhook` ("GHL coupon tag failed") and confirm the transaction has that description.
