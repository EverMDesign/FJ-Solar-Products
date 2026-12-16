# Coupons: How They Work

How to create a coupon in EverReach and exactly what each setting does on the website.

---

## The big idea

**You create and manage coupons in EverReach. The website reads them from there.**

- You do **not** need to do anything on the website, press Sync Now, or ask EMD.
- A **new** coupon works within about **20 seconds** of saving it.
- A **change** to an existing coupon (pausing it, changing the discount, changing the end date) can take up to **5 minutes** to show on the website.

---

## Adding a coupon in EverReach

Go to **Payments > Coupons** and create a new coupon. Fill in these settings:

| Setting | What to enter |
|---|---|
| **Name** | Anything that helps you recognize it. Customers never see this. |
| **Code** | What the customer types, for example `FANDIS`. Capital or lowercase doesn't matter. Keep it short, with no spaces. |
| **Discount type** | **Percentage** or **Amount** (dollars). See below. |
| **Discount value** | The number. `5` means 5% or $5 depending on the type. |
| **Products** | **Pick the products the coupon applies to.** Always choose them yourself. See "Products" below. |
| **Start date / End date** | When the coupon works. Optional end date. |
| **Limit per customer** | Check it for **once per customer**. See below. |
| **Status** | Active or inactive. |

(Exact label wording in EverReach may differ slightly. The behavior below is what matters.)

Save it, and it's ready.

---

## What each setting does

### Percentage vs. Amount

This is the one that surprises people, so here are real examples.

**Percentage** takes that percent off **every eligible item** in the cart.

> Coupon: 5% off Onboard Generators. A customer buys 2 generators at $269 each.
> Each one is discounted by $13.45, so the discount is **$26.90** in total.

**Amount** takes that many dollars off **one item, once per order**, no matter how many the customer buys.

> Coupon: $50 off External Fan Kit. A customer buys 2 Fan Kits at $69.99 each.
> Only **one** kit gets the $50 off. The customer pays $19.99 + $69.99, so the discount is **$50.00** in total, not $100.

Details that apply to both:
- A discount can **never** make an item cost less than $0. If a $50 coupon is used on a $40 item, the discount is $40.
- If the amount coupon fits several eligible items, the **most expensive** one gets the discount.
- **Shipping is never discounted.** Only products are.
- **Sales tax is worked out after the discount**, so the customer pays tax on the lower price.

### Products

The coupon only discounts the products you picked. Other items in the same cart are charged full price.

> Coupon for Fan Kits only. Customer has 1 Fan Kit and 1 Generator in the cart. Only the Fan Kit is discounted.

If a customer enters the code with none of those products in their cart, they see a message naming the product the code applies to, and nothing is discounted.

> **Tip:** always select products explicitly. Don't leave the product list empty expecting "all products". We haven't confirmed how an empty list behaves.

### Once per customer (the "limit per customer" setting)

**What it means:** each customer can use that code **one time**. The customer is identified by their **email address**.

What happens when it's checked:
1. When the customer enters the code, the cart asks for their **email**.
2. The website checks whether that email has already used this code.
3. If **not used**, the discount applies. If **already used**, the customer sees: *"This promo code has already been used with that email."*
4. When their order is paid, the website remembers it by putting a tag on their contact in EverReach, for example `coupon-used:fandis`.
5. On the card page the email is locked to the one they entered, so they can't type a different one.

What happens when it's **not** checked: the cart doesn't ask for an email, and the customer can use the code on as many orders as they like.

Things to know:
- **A different email gets around it.** A customer could use a second email address to use the code again. The website can't tell they're the same person. This is the same in any online store without customer accounts.
- **It only counts paid orders.** Typing the code and not buying doesn't use it up.
- **Letting someone use it again:** open their contact in EverReach and remove the tag `coupon-used:<code>` (for example `coupon-used:fandis`). They can use the code again.

### Start date and end date

- Before the start date, customers see: *"That promo code is not active yet."*
- After the end date, customers see: *"That promo code has expired."*
- An empty end date means the coupon never expires.

### Status (active / inactive)

Set a coupon to **inactive** to switch it off without deleting it. Customers then see *"That promo code is not valid."* It can take up to 5 minutes to take effect. You can switch it back on later.

### Usage limit ("limit total uses")

> **Do not rely on this one yet.** EverReach counts uses only for orders taken inside EverReach itself. Website orders are paid through Authorize.net, so they **aren't counted**, and a coupon with a usage limit would never run out. To stop a coupon, set it to inactive or give it an end date instead.

---

## What the customer sees

1. On the cart page they type the code and click **Apply**.
2. If it's a once-per-customer code, they're asked for their email, then click Apply again.
3. A green box shows the code is applied, and a **Discount** line appears above shipping.
4. They can click **Remove** to take it off.
5. If they change the cart afterward (for example remove the product the coupon is for), the website checks again. If the coupon no longer qualifies, it's removed and they're told why.

Messages a customer can see:

| Situation | Message |
|---|---|
| Wrong, switched-off or misspelled code | That promo code is not valid. |
| Before the start date | That promo code is not active yet. |
| After the end date | That promo code has expired. |
| No eligible product in the cart | The code only applies to *(product name)*. Add one to your cart. |
| Email already used it | This promo code has already been used with that email. |

---

## What you see after an order with a coupon

- **New order email (to you) and customer confirmation email:** a green **Coupon (CODE) -$X.XX** line between Subtotal and Shipping. Orders without a coupon don't show it.
- **EverReach contact:** the order note has a `Coupon: CODE (-$X.XX)` line, and (for once-per-customer codes) the contact gets the `coupon-used:` tag.
- **ShipStation:** the order has an internal note, for example *Coupon FANDIS applied: -$50.00*, and item prices show what the customer actually paid, so the order total matches the payment.
- **Authorize.net:** the order shows the discounted prices, plus the description *Promo FANDIS (-$50.00)*.

---

## What coupons can't do (yet)

- **Free shipping** coupons. Shipping is never discounted.
- **Minimum quantity** rules, such as "only valid with 5 or more".
- **Bulk or tiered pricing**, such as "$250 each when you buy 10".
- **Stacking.** One code per order.
- **Per-dealer codes** that only certain customers can see.
- **Usage limits** that count website orders (see above).

If you want any of these, tell us and we'll scope it. Some are simple to add.

---

## Quick reference

| I want to... | Do this |
|---|---|
| Give 10% off a product | Type: Percentage, value 10, pick the product |
| Give $25 off a product (once per order) | Type: Amount, value 25, pick the product |
| Let each customer use it only once | Check the limit-per-customer setting |
| Run a sale for a week | Set a start and end date |
| Turn a coupon off | Set it to inactive |
| Let a customer reuse a once-per-customer code | Remove their `coupon-used:<code>` tag in EverReach |
| Check it works | Type the code in the cart with the right product in it and look at the discount line |

---

## Current coupons (test codes)

| Code | Discount | Applies to | Once per customer |
|---|---|---|---|
| `FANDIS` | $50 off, one item per order | External Fan Kit | Yes |
| `2MHLU5M` | 5% off each item | Onboard Generators | No |

Both were created for testing. Create your real coupons the same way.
