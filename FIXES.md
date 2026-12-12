# Fixes applied to Mahaveer Motors

Everything below was reproduced first, fixed, then re-tested against a production
build (`next build` + `next start`) using a copy of your own database:
78 API checks, 43 browser checks, a legacy-data migration test and a
restart-persistence test all pass. `eslint` reports 0 errors, `tsc` is clean.

Run `git diff` to see every change (the `.git` folder from your zip is included).

## Tooling and build

| # | Problem | Fix |
|---|---------|-----|
| 1 | `npm run lint` failed: `next lint` was removed in Next.js 16 | script is now `eslint .` |
| 2 | `eslint.config.mjs` crashed ("circular structure") with eslint-config-next 16 | rewritten with the native flat config |
| 3 | `formatCarDto` / `CarRow` were exported from an API route file. Next.js only allows HTTP handlers there and its route type-check rejects extra exports (TS2344) | moved to `src/lib/cars.ts` |
| 4 | 8 lint **errors** reported by your own config (state set inside effects, components created inside render) | rewritten (`useSyncExternalStore`, render functions, timers) |
| 5 | Libraries | updated: eslint 10, framer-motion 15, @astryxdesign 0.7.23, lucide-react 1.90, react 19.3, @types/node 22.20.8. TypeScript stays on 5.9 (eslint-config-next does not support 6.1+/7 yet) |

## Data and security bugs

| # | Problem | Fix |
|---|---------|-----|
| 6 | Every text field was HTML-escaped **before saving**, but React escapes again on screen, so users saw `Black &amp; Beige`, `I&#x27;m interested`, `Android Auto &amp; Apple CarPlay`. Each edit escaped it again (`&amp;amp;`) | text is stored as typed. A one-time migration (runs once at start-up, flagged in the new `app_meta` table) repairs rows already damaged by the old behaviour |
| 7 | Stored XSS: the regex "sanitiser" for the car description let `<img/src=x/onerror=...>` and `<svg/onload=...>` through | allow-list sanitiser (only bare `p br strong b em i u ul ol li h3 h4 blockquote` survive), applied when saving **and** when reading (so old rows are safe too). Tested with 21 attack strings |
| 8 | CSV exports: customer-typed text such as `=HYPERLINK(...)` ran as a formula in Excel | cells starting with `= + - @` are neutralised; UTF-8 BOM added so Odia/Hindi names open correctly |
| 9 | Role permissions were defined but ignored on many admin endpoints (a content manager could read users, payments, sessions, audit log, exports; a support agent could edit banners, site settings, bookings) | every admin endpoint now checks the matching permission; site-wide settings are Super-Admin only; admin tabs a role cannot use are hidden |
| 10 | Online "token" bookings were saved as **completed payments** with no payment taken, so anyone could add fake revenue (a guest could post ₹5,00,000) | they start as `pending`; the Payments tab has new **Confirm Paid / Mark Failed** buttons |
| 11 | Login lock: after the 15-minute lock ended, a single typo locked the account again | failure counter restarts when a lock expires |
| 12 | A password change left every other device signed in; no limit on guessing the current password | other sessions are signed out; attempts are rate-limited |
| 13 | An admin could demote themselves or the last Super Admin; a role edit without permissions silently edited a *user* | blocked with a clear message |
| 14 | CMS links/images accepted `javascript:` values | only `/path` or `https://` accepted |
| 15 | Demo data was re-seeded on every restart whenever a table was empty (delete all offers, restart, they came back) | demo data is seeded once per database (single transaction) |

## Functional bugs

| # | Problem | Fix |
|---|---------|-----|
| 16 | Catalog: the filter panel was a component created inside render, so it **remounted on every keystroke** and the price boxes lost focus after one character | fixed |
| 17 | Catalog: default price ceiling of ₹50 lakh silently hid dearer cars | ceiling follows the stock |
| 18 | Home category tiles link with slugs (`ev-hybrid`) but the filter compared names, so "EV & Hybrid" showed 0 cars and the dropdown showed the wrong value | slugs and names both work |
| 19 | Header "Saved" link did nothing while already on `/cars` | filters re-read the URL |
| 20 | Editing a car skipped the "discount must be lower than price" check that creating one had | added |
| 21 | Booking/enquiry/review/payment with a deleted or unknown car id returned a 500; booking dates like `not-a-date` or past dates were accepted | proper 404/400 messages; real calendar date required, not in the past |
| 22 | AI advisor read "1.5 litre diesel under 20 lakh" as a ₹1.5 lakh budget | engine sizes are no longer mistaken for lakhs; "crore" supported |
| 23 | Offers and coupons never expired, and a hard-coded `2026-12-31` default would have made every new coupon expire on 31 Dec | expired items are hidden automatically; new fields for validity dates; defaults roll forward |
| 24 | Booking form default date was hard-coded to `2026-12-15` and allowed past dates | defaults to tomorrow, `min` = today |
| 25 | Error messages on the home, contact, booking and review forms were shown in green "success" style; network failures were unhandled | red alerts; network errors handled |
| 26 | Admin tabs ignored failures: a rejected save, duplicate coupon or failed ticket reply looked successful (and cleared what you typed) | every admin action now reports success/failure and keeps your input on failure |
| 27 | Payments: pressing **Cancel** on the refund-reason prompt still refunded the payment | cancel cancels |
| 28 | Admin forms could save placeholders over real settings if opened before data loaded (CMS, version policy) | forms wait for the real data |
| 29 | Admin login let non-customer, non-staff roles (e.g. vendor partner) "log in" to a screen that just reloaded | clear "no staff access" message |
| 30 | Uploading to the real Creta car deleted its existing photo; a bad file in a batch left earlier files orphaned on disk | fixed |
| 31 | Phone numbers entered as `+91 77518 99701` produced broken `tel:+91+91...` links | shared normaliser for call links, WhatsApp links and display |
| 32 | Smaller: home hero could show a sold car; empty "Featured/Offers" headings; duplicate category names caused a 500; dashboard totals showed `null` on empty tables; EMI divided by zero for tenure 0; vendor city could not be entered; payout settle had no confirmation | fixed |

## Behaviour changes to be aware of

* Support agents can no longer edit bookings; finance can; content managers no longer see finance/user data (this is what the role matrix already said).
* New online token bookings appear as **pending** until someone clicks **Confirm Paid**.
* Offers/coupons whose "valid until" date has passed disappear from the site. Your two demo offers and two demo coupons expire on **2026-12-31**, so add new ones in the admin before then.
* After the first start-up, `data/mahaveer-motors.db` gets one extra table (`app_meta`). Nothing else in your data is changed except the repair of already-escaped text.

## Noticed but left alone

* `.env.local` begins with a UTF-8 byte-order mark. Next.js tolerates it; other tools (Docker `--env-file`, `source`) may not.
* `.env.local` holds your real JWT secret and admin password. It is git-ignored (your git history only contains the placeholder values from the old `.env.example`), but it was inside the zip you sent, so do not share that zip publicly, and rotate both values if you already have.
* `x-forwarded-for` is trusted for rate limiting. Behind a proxy that is right; exposed directly it can be spoofed.
