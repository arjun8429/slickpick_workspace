# Slick Pick Sales

A mobile-first workspace for Slick Pick’s sales team. Admin and Sales Executive accounts use the same app with access controlled by Supabase row-level security.

## Local setup

Use Node.js 22.23.5 (pinned in `.nvmrc`) and npm. With nvm, `nvm install` installs the pinned Node version and `nvm use` selects it for this shell. Run `npm ci` to install dependencies from the lockfile.

The local `.env` is ignored by Git. On a fresh clone, run `cp .env.example .env` to create it. In your Supabase project's **Connect** dialog, copy the **Project URL** and publishable key. Paste the values into these two lines in `.env`, immediately after each equals sign:

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

Use the project's base URL and publishable key. Vite includes both values in the browser bundle. The app expects the existing `public.profiles` table and owner-created accounts.

## Security

Use only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the frontend. Never put any secret or elevated service key in browser code, `.env`, source control, or build output.

Run `npm run dev` to start Vite and open the URL it prints. Restart Vite after editing `.env`.

## Visit form database setup

Run [the sales visit logs migration](supabase/migrations/202611280001_sales_visit_logs.sql) in your project's Supabase SQL Editor before rolling out the new form. It uses PostgreSQL 15 or later and expects the existing `profiles`, `visits`, `shops`, and `visit_items` tables. The migration adds visit logs, a combined visit history, and a private photo bucket. A sales executive can submit their own visit without clocking in. Existing visit reports remain available.

Run [the Admin Visits migration](supabase/migrations/202611280008_admin_visit_history.sql) once the visit migrations are in place. In **Admin → Visits**, the combined history includes former salespeople. The salesperson filter lists active Sales Executive accounts.

Run [the visit feedback migration](supabase/migrations/202611280010_visit_admin_feedback.sql) to enable Admin visit details, tickets, and follow-up requests. Admins can send a note from the list or the visit detail. Sales can open their own visit to read the notes.

Run [the visit edit repair](supabase/migrations/202611280009_repair_visit_edits.sql) to restore the permissions for editing owned visits and make corrected shop details available in the saved-outlet lookup. It expects the structured visit form from migration 004. Migration 005 is also required to edit loose-order quantities.

Run [the visit location reason migration](supabase/migrations/202611280006_visit_location_reason.sql) to enable saving visits when GPS is unavailable. Visits with a GPS fix can save while this migration is pending.

## Admin product and stock management

Run [the Admin Product Management migration](supabase/migrations/202611280011_admin_product_management.sql) in the Supabase SQL Editor. In **Admin → Stock**, you can add products with opening stock, edit pricing and stock details, or delete products. Products linked to past visits or quotes are archived so their history remains available. Archived products can be reactivated using **Edit product → Active**.

## Quotation database setup

Run [the sales quotes migration](supabase/migrations/202611280007_sales_quotes.sql) in the Supabase SQL Editor before deploying the quotation feature. It uses the existing `profiles` and `products` tables.

In the app, open **Admin → Quote register → Product GST** and set the GST rate for each product that Sales can quote. A blank setting leaves that product unavailable for quoting. Enter `0` for an explicit zero rate. Quotes treat catalogue prices as pre-GST, calculate GST on discounted products, and add delivery as the final charge.

Sales can generate quotations from their dashboard and reopen their own saved quotes. Admin can search the Quote Register by customer, salesperson, or quote number. Issued quotes retain the original product details, rates, and totals. Use **Download PDF** or **Share PDF** from a saved quote.

Run [the visit date and order bills migration](supabase/migrations/202611280012_visit_date_and_order_bills.sql) after migrations 007 and 008, followed by [the Billing Register migration](supabase/migrations/202611280013_billing_register.sql). Use **Create bill** on a saved quote to open the numbered bill. **Billing** lists saved bills with date and search filters. Admin can also filter by salesperson. Open any accessible bill to use **Download bill** or **Share bill**.

## Attendance place names

Attendance shows the nearest named Indian locality and its district when the saved GPS point is close enough to an entry. The browser matches coordinates against the bundled place index.

The index adapts the [GeoNames](https://www.geonames.org/) India gazetteer and district codes under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). To refresh it, download `IN.zip` and `admin2Codes.txt` from the [GeoNames data export](https://download.geonames.org/export/dump/), extract `IN.txt`, and run `node scripts/build-attendance-places.mjs IN.txt admin2Codes.txt`.

## Check and preview

- `npm run typecheck` checks the app and Vite config in TypeScript strict mode.
- `npm run lint` runs Oxlint.
- `npm run build` type-checks and creates the production app in `dist/`.
- `npm run preview` serves that build locally, including the manifest and service worker. Rebuild after changing any environment variables.

For PWA testing, open the preview URL in Chrome. Check **Application → Manifest** and **Application → Service Workers** in DevTools. Use **Install Slick Pick** to check that the app opens in its own window. Once the service worker controls the page, switch offline and reload to verify the shell still loads. A worker update offers a reload so users can finish their current task first.

## Deploy on Netlify

1. Import the GitHub repository into Netlify and select `UAT` as the deploy branch for this site. Netlify reads the Node version from `.nvmrc` and the build command, publish directory, and route rewrite from `netlify.toml`.
2. Set `VITE_SUPABASE_URL` to the HTTPS project base URL and `VITE_SUPABASE_PUBLISHABLE_KEY` to its publishable key in Netlify’s build environment. Deploy again after changing either variable.
3. Use the same Supabase project as local if the hosted app should use the same accounts and data. Confirm that project already has the migrations through `202611280013_billing_register.sql`. For a separate project, set up the baseline tables and employee accounts before applying the migrations in numeric order.
4. Open the site’s HTTPS URL, sign in with an Admin account and a Sales Executive account, and refresh a visit or billing detail page directly. Try attendance with GPS permission and download a bill before sharing the URL with staff.

Set the Supabase Auth **Site URL** to the final HTTPS address if account emails need to send employees to the hosted app. The workspace uses email and password sign-in.

### Install on employee phones

- **Android Chrome:** Open the HTTPS URL, tap **⋮ → Add to Home screen → Install**.
- **iPhone Safari:** Open the HTTPS URL, tap **Share → Add to Home Screen**, turn on **Open as Web App** if shown, then tap **Add**.

Employees launch **Slick Pick** from their home screen and sign in with their own account. The app requests location permission when they use a location-enabled feature. A connection is required to authenticate and save records to Supabase.
