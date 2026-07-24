# Budget

A personal budgeting app for irregular, event-based income against fixed monthly costs.
React + Vite on the front, Supabase for auth and data, deployed to GitHub Pages.

---

## Setting it up (about 20 minutes, once)

### 1. Supabase

Make a **new** Supabase project — don't reuse the TaskFlow one. That project has
anonymous read policies enabled for the iOS widget, and this data shouldn't live
anywhere near those.

1. Open **SQL Editor** and run `budget-schema.sql` in full. Safe to re-run.
2. Go to **Authentication → Sign In / Providers → Email** and make sure email +
   password is on.
3. Open the deployed site, click **Create an account**, sign up with your email.
4. Come straight back to **Authentication** and turn **off** new user signups.
   This matters: the site is public, so without this anyone could create an
   account in your project. They could never see your rows — Row Level Security
   scopes everything to your user id — but they'd be squatting in your quota.
5. **Project Settings → API**: copy the Project URL and the `anon` public key.

### 2. GitHub

Create a repository and push this folder to it. On a free account the repo must
be **public** for Pages to work; private repos need GitHub Pro. Public is fine —
there are no secrets in this code (see below).

Then:

1. **Settings → Pages → Source**: choose **GitHub Actions**.
2. **Settings → Secrets and variables → Actions → New repository secret**, twice:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Push to `main`. The workflow builds and publishes automatically.

Your site lands at `https://<username>.github.io/<repo-name>/`.

### 3. Your phone

Open that URL in Safari → Share → **Add to Home Screen**. It gets an icon and
opens without browser chrome. Sign in once; the session lasts months.

---

## About the anon key

It ends up in the built JavaScript, which is publicly served. That's by design —
it identifies the project, it doesn't grant access. Access is controlled by Row
Level Security, which restricts every row to `auth.uid() = user_id`. Signing in
is what gets you past it.

The one thing that key *does* allow without a login is creating an account, which
is exactly why step 4 above turns signups off.

---

## Local development

```bash
npm install
cp .env.example .env      # fill in your two values
npm run dev
```

## How the numbers work

- **Free to spend** — what's actually yours. Deducts fixed costs that have already
  gone out *and* ones still due this month, so it stays steady all month.
- **Your account should read** — what the bank shows today. Falls as each bill lands.
- **Buffer** — the projected blood test payout, shown as floor / likely / ceiling.
  Deliberately never folded into "free to spend", because you can't know it until
  the test.
- **Approval rate** — starts as a guess, then switches to your own measured rate
  once you've logged a couple of payouts.

## The Plan tab

Everything arriving this month — the monthly support, donations, any payout —
pours into a waterfall and fills your needs in order. Each need is filled
completely before the next one sees anything, which is what actually happens
when money is tight: rent doesn't get 80% paid.

Whatever survives to the bottom is the **fun fund**, divided by percentages
rather than fixed amounts, so the split keeps its shape whether the month was
good or thin. Reorder needs with the arrows to decide what gets protected when
a month comes up short; a need that can't be covered shows the gap in red.

Groceries sit in that list as an *estimate* rather than a bill — it reserves
the money so the fun fund isn't quietly spending your food budget.

Rates and bonus tiers live in the database, not the code, so changing one is a
data edit rather than a deploy.
