# A Maleek Data App

Express + PostgreSQL VTU application for authentication, wallets, Paystack bank funding, and MELE DATA readiness.

## Render environment variables

Required:

- `DATABASE_URL`
- `JWT_SECRET`
- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_PUBLIC_KEY`
- `MELE_DATA_API_KEY`
- `MELE_DATA_BASE_URL`
- `APP_URL`

Optional:

- `CORS_ORIGIN`
- `MELE_DATA_AUTH_STYLE=bearer` or `api-key`

## Setup

```bash
npm install
npm run migrate
npm start
```

## Paystack webhook

Register this URL in the Paystack dashboard:

```text
https://YOUR-APP.onrender.com/api/payments/paystack/webhook
```

The endpoint validates `x-paystack-signature`, accepts `charge.success` in NGN, matches the customer to a wallet, and uses the Paystack reference as an idempotency key.

## MELE DATA

Do not enable purchases until the official MELE DATA sandbox endpoint and plan schema are confirmed. The API key must remain server-side only.
