# A Maleek Data App

Express + PostgreSQL VTU application for authentication, wallets, Paystack bank funding, and MELE DATA readiness.

## Render environment variables

Set secrets only in Render's environment settings—never commit them to GitHub:

- `DATABASE_URL`
- `JWT_SECRET` (use a long, random value)
- `PAYSTACK_SECRET_KEY` (use a test key first)
- `PAYSTACK_PUBLIC_KEY`
- `MELE_DATA_API_KEY` (only when official integration details are confirmed)
- `MELE_DATA_BASE_URL` (only when supplied by MELE DATA)
- `APP_URL`

Optional: `CORS_ORIGIN`, `MELE_DATA_AUTH_STYLE`.

## Deploy

Build command: `npm install`

Start command: `npm start`

Run the database migration once after configuring `DATABASE_URL`:

```bash
npm run migrate
```

## Paystack webhook

Register this URL in the Paystack dashboard:

```text
https://YOUR-APP.onrender.com/api/payments/paystack/webhook
```

The webhook validates Paystack's HMAC signature, verifies each transaction against Paystack's API, requires a successful NGN payment, matches the customer to a user, and credits a unique reference at most once. Dedicated virtual accounts may require activation/approval by Paystack for the merchant account.

## MELE DATA

Do not enable purchases until the official MELE DATA sandbox endpoint, authentication requirements, request schema, and plan IDs are confirmed. Keep the API key server-side only.
