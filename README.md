# A Maleek Data App

A VTU application for data, airtime, wallet funding, and bill payments.

## Security setup

Do not commit API secrets. Configure these in Render:

- `DATABASE_URL`
- `JWT_SECRET`
- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_PUBLIC_KEY`
- `MELE_DATA_API_KEY`
- `MELE_DATA_BASE_URL` — sandbox or live URL supplied in your MELE DATA dashboard
- `MELE_DATA_AUTH_STYLE` — optional, `bearer` (default) or `api-key`
- `APP_URL` — public Render URL

## Run

```bash
npm install
npm run migrate
npm start
```

## API routes

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/forgot-password`
- `GET /api/wallet/balance`
- `POST /api/wallet/fund/create-account`
- `GET /api/wallet/transactions`
- `POST /api/payments/paystack/webhook`
- `GET /api/products/data`
- `POST /api/purchases/data`
- `POST /api/purchases/airtime`
- `GET /api/purchases/:reference`

## Paystack configuration

Set the webhook URL in your Paystack dashboard to:

```text
https://YOUR-RENDER-APP.onrender.com/api/payments/paystack/webhook
```

The webhook endpoint verifies `x-paystack-signature` and processes `charge.success` once only.
