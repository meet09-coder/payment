# Boundary XI — Supabase setup (admin panel)

This repository remains a static GitHub Pages site. Supabase provides the database and admin authentication. The player profile and payment-reference flow now submits new registrations directly to Supabase. The existing Google Apps Script deployment and Google Sheet remain available for historical records, but new submissions are saved in Supabase.

## Step 1 — Create the Supabase project

1. Open https://supabase.com/ and sign in with your own account.
2. Select **New project** and create a project named **Boundary XI**.
3. Choose a strong database password and save it in your own password manager. Do not put it in GitHub or send it in chat.
4. Choose the closest region available to your players.
5. Wait for the database to finish provisioning.

## Step 2 — Copy the browser-safe project settings

1. Open the project dashboard.
2. Go to **Project Settings → API Keys** (the exact menu label may vary).
3. Copy the **Project URL**.
4. Copy the **publishable key** (usually begins with sb_publishable_). A legacy anon public key can also be used if the dashboard only shows that format.
5. In this GitHub repository, open **supabase-config.js** and replace:
   - https://YOUR_PROJECT_REF.supabase.co with your Project URL.
   - YOUR_SUPABASE_PUBLISHABLE_KEY with the publishable / anon key.
6. Commit the change.

The Project URL and publishable/anon key are intended for browser use. The database is protected by Row Level Security. **Never copy a service_role key or an sb_secret_ key into this repository, HTML, or browser JavaScript.**

## Step 3 — Create the database tables and security policies

1. In Supabase, open **SQL Editor → New query**.
2. Open **supabase/schema.sql** in this repository and copy the full contents.
3. Paste it into the SQL Editor and click **Run**.
4. Confirm the query finishes without an error.

The script creates:
- **registrations** — player and payment-reference records.
- **admin_users** — the allow-list of people who can use the admin panel.
- **registration_audit** — a record of status changes made by admins.
- Row Level Security policies and restricted database grants.

Public visitors can insert the player-provided fields only. They cannot read registrations or set payment, auction, or refund statuses. Only an allow-listed admin can read records and update those statuses.

## Step 4 — Allow secure public registration submissions

Because the public website must not be allowed to read the registrations table, create a small database function that inserts one player record and returns only its registration code.

1. In SQL Editor, open a new query.
2. Copy and run the complete contents of **supabase/public_registration_rpc.sql**.
3. Confirm it completes successfully.

This function replaces direct anonymous table insertion with a narrowly scoped RPC. It does not allow public users to read registrations or set payment, auction or refund statuses.

## Step 5 — Create your first admin login

1. In Supabase, open **Authentication → Users**.
2. Add a user for the organizer email address. Set a strong password and confirm the email if the dashboard offers that option.
3. Open **SQL Editor → New query**.
4. Replace YOUR_ADMIN_EMAIL@example.com in the query below with the exact email used in step 1, then run it:

    insert into public.admin_users (user_id, email, role)
    select id, email, 'owner'
    from auth.users
    where lower(email) = lower('YOUR_ADMIN_EMAIL@example.com')
    on conflict (user_id) do update
    set email = excluded.email;

5. The query should insert one row. If it inserts zero rows, check that the Auth user exists and the email matches.
6. Keep this admin email and password private. Do not create admin accounts for players.

## Step 6 — Open the admin panel

After GitHub Pages has deployed the commit, open:

https://meet09-coder.github.io/payment/admin.html

Sign in with the admin email and password created above. New registrations submitted through the player website will appear in the dashboard. Existing Google Sheet rows are not imported automatically.

## Step 7 — Understand the payment statuses

- **Submitted** means the player entered a UPI transaction reference. It is not proof that money arrived.
- **Verified** should be selected only after the organizer matches the reference to the bank credit.
- **Rejected** means the supplied reference could not be verified.
- A verified player moved to **Not selected** is automatically marked **Refund pending**. Change the refund to **Processed** only after the refund has actually been sent.
- The page never treats a player-supplied screenshot or UTR as automatic payment proof.

## What happens next

The player form now inserts directly into Supabase at the final submit step. Supabase generates a registration code and sets the initial payment status to `submitted`. The admin can mark the payment verified only after matching the UPI reference to an actual bank credit. Existing Google Sheets rows still need a separate import if you want them in the dashboard.


## Step 8 — Player submission flow

The player enters profile details on `register.html`, pays using UPI, and submits the UTR on `payment.html`. The final step inserts the player-provided fields into `public.registrations`. The database supplies the registration code and initial status values. A duplicate transaction reference is rejected by a unique database index. A submitted UTR is not payment proof; verify bank credit manually before changing the status to `verified`.


For existing projects, run `supabase/public_registration_rpc.sql` after the original schema. New projects can run the updated full `supabase/schema.sql` once.
