# Commission Tracker

A lightweight, private web app for tracking project-based commission income. It calculates what you earn each month after tax, converts it to your local currency, and keeps a running total across projects.

Built with plain HTML, CSS and JavaScript. Hosted on **GitHub Pages**, with data stored in **Supabase** behind a login.

## Features

- **Per-project tracking**: project name, company, country, yearly cost, currency, tax rate, commission %, start and end dates.
- **Monthly commission model**: commission is earned every month until the project ends.
- **Earned so far**: running total of finished months. Leave the end date empty while a project is running, and fill it in when it finishes.
- **Tax rate changes**: add a date and a new rate, and it applies from that month onward.
- **Country list**: editable tax rates per country, plus your own custom entries.
- **Currency conversion**: live exchange rate to your local currency, editable per project and saved with it.
- **Multi-device**: sign in on phone, Mac or Windows and see the same data.
- **Mobile friendly**: the project table becomes cards on small screens.
- **Backup**: export and import JSON.

## How the calculation works

```
monthly cost       = yearly cost / 12
after-tax monthly  = monthly cost x (1 - tax %)
monthly commission = after-tax monthly x commission %
```

Example: a 60,000 yearly project at 30% tax and 2% commission.

| Step | Amount |
|---|---|
| Monthly cost (60,000 / 12) | 5,000 |
| After 30% tax | 3,500 |
| Commission (2%) | **70 per month** |

The commission repeats for each month from the start date to the end date. If the tax rate changes, months before the change keep the old rate.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript |
| Hosting | GitHub Pages |
| Database and auth | Supabase (PostgreSQL, email login, row-level security) |
| Exchange rates | open.er-api.com |

## Project structure

```
.
├── index.html    # Projects page: totals, search, list, edit, delete, backup
├── add.html      # Add or edit a project, manage tax rates
├── common.js     # Login and the commission calculation
├── config.js     # Supabase URL and publishable key
├── style.css     # Styles, including the mobile layout
└── schema.sql    # Database tables and security policies
```

## Getting started

1. **Create a Supabase project** at [supabase.com](https://supabase.com).
2. **Create the tables**: open SQL Editor, paste `schema.sql`, and run it.
3. **Set up login**: keep the Email provider enabled, add your user under Authentication > Users (tick Auto Confirm), then turn off "Allow new users to sign up".
4. **Add your keys** in `config.js`:
   ```js
   const SUPABASE_URL = 'https://your-project.supabase.co';   // base address only, no path
   const SUPABASE_ANON_KEY = 'sb_publishable_...';            // publishable key
   ```
5. **Publish**: in the repo, go to Settings > Pages, choose `main` and `/ (root)`.
6. Open `https://<username>.github.io/<repo>/` and sign in.

## Security

- Only the **publishable** key belongs in this repo. It is designed to be public.
- **Never commit** a `sb_secret_` or `service_role` key. `common.js` refuses to run if it finds one.
- Row-level security in `schema.sql` limits every user to their own rows, so the public key cannot read anyone's data.
- Sign-ups are disabled after setup, so only accounts you create can log in.
- The repository holds code only. Project data lives in Supabase.

## Notes

- A free Supabase project pauses after about a week without use. Open the dashboard and click **Restore project**. Data is kept.
- Tax rates for Germany and Poland are placeholder defaults. Change them to your real rates.
- This tool is for personal tracking and is not tax or financial advice.
