# Trade Journal

A personal trading / backtest journal. Three pages:

- **Journal** (`/`): add a trade. Every text box grows as you type, so long notes are never clipped. Recent trades are listed below with edit and delete.
- **Data** (`/data`): every trade, filterable by year, month, ISO week, weekday, exact date, date range, entry time range, direction, result, bias, mistake tag and free text. Table or card view. Download the *filtered* set as CSV or JSON.
- **DB Status** (`/db-status`): storage used in Neon and MongoDB, trade count in each, and which database currently receives new trades.


## Storage routing

Neon (Postgres) is the primary database. Each write checks Neon's reported database size (cached for 60 s). Once it passes `NEON_OVERFLOW_MB` (default 460 MB, under the 512 MB free limit), new trades go to MongoDB instead. Reads always merge both databases, and each trade remembers where it lives, so edits and deletes go to the right place.

If only one of the two is configured, everything goes there.

## Setup

1. Create a Neon project and copy the connection string (the pooled one is fine).
2. Create a MongoDB Atlas cluster (M0 free tier is enough), allow access from anywhere (`0.0.0.0/0`, needed for Vercel), and copy the connection string.
3. Copy `.env.example` to `.env.local` and fill in the values. The `trades` table / collection is created automatically on first use.
4. Run locally:

```bash
npm install
npm run dev
```

## Deploy on Vercel

1. Push this folder to a GitHub repo.
2. In Vercel, **Add New Project**, import the repo. Framework is detected as Next.js, no build settings needed.
3. Under **Environment Variables**, add `DATABASE_URL`, `MONGODB_URI` and optionally `MONGODB_DB`, `NEON_LIMIT_MB`, `NEON_OVERFLOW_MB`, `MONGO_LIMIT_MB`.
4. Deploy.

The Neon Vercel integration can also inject `DATABASE_URL` automatically if you prefer.

## API

| Method | Route | Notes |
| --- | --- | --- |
| GET | `/api/trades` | JSON list. Accepts every filter as a query param. Add `format=csv` or `format=json` for a download. |
| POST | `/api/trades` | Create. Body is the trade fields; `tradeDate` (YYYY-MM-DD) and `direction` (Buy/Sell) are required. |
| PUT | `/api/trades/:id?source=neon\|mongo` | Update. |
| DELETE | `/api/trades/:id?source=neon\|mongo` | Delete. |
| GET | `/api/storage` | Usage of both databases and which one receives new trades. |
