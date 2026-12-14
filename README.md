# Trade Journal

A personal trading / backtest journal. Four pages:

- **Journal** (`/`): when you take a trade, fill the three **Before the trade** fields (bias, who convinced you, rating before out of 10) and tap Add trade. It is saved with today's date as "Outcome pending". After it closes, open it and complete the rest: trade details (date, Buy/Sell, liquidity, times, R:R), market read (strength & momentum and volume on 4H / 1H / 5m), setup (incl. SL size and A+ setup), charts, outcome (result, rating after, what the market did after you exited) and the discipline check (incl. doubt and any rule deviation). Buy/Sell is required once a result is set. Every text box grows as you type.
- **Trade** (`/trades/:id`): the full trade with its 4H / 1H / 15m / 5m chart screenshots. Tap a chart to view it full screen (swipe or arrow keys to switch timeframe).
- **Data** (`/data`): every trade, filterable by date parts, entry time, direction, result (incl. pending), liquidity, conviction, A+ setup, doubt, overtrade, minimum rating before / after, bias, mistake and free text. Table or card view, with average ratings in the summary. Download the *filtered* set as Excel, PDF, Word, CSV or JSON, with links to each chart.
- **DB Status** (`/db-status`): storage used in Neon and MongoDB, chart storage, and roughly how many more trades with charts will fit.

## Downloads

The **Download** button on the Data page saves whatever the filters currently show:

| Format | What you get |
| --- | --- |
| Excel (.xlsx) | One row per trade, one column per field, with column widths and a filter row |
| PDF (.pdf) | A report, one trade per page, grouped the same way as the trade page |
| Word (.docx) | The same report, editable, with clickable chart links |
| CSV (.csv) | A plain table any app can open |
| JSON (.json) | The raw values, for backups |

Charts are linked rather than embedded, because they are stored as WebP, which Word and PDF cannot display. The links open in the journal, so you need to be signed in.

## Fields

Every field is defined once in `src/lib/fields.ts`, including the question shown in the app. Validation, the Neon columns (added automatically on first request), MongoDB normalisation, every download and the text search all read from that list, so a new field is one entry there plus its input in `TradeForm`, and the wording can never drift between the form, the trade page and the downloads.

## Chart screenshots

Images are compressed in the browser (max 1920 px, WebP, JPEG fallback) to roughly 100-400 KB, plus a ~480 px thumbnail for lists. They are served from `/api/charts/:id` with a one-year immutable cache, so repeat views do not hit storage. Replacing a chart creates a new id; deleting a trade deletes its charts.

Where the bytes go:

- **Cloudflare R2** (recommended, 10 GB free, no download fees) when all four `R2_*` variables are set. The browser uploads straight to R2 with short-lived presigned URLs. If R2 cannot be reached from the browser's network, the upload automatically goes through the app instead, which writes to R2 itself.
- **MongoDB** otherwise, inline in the `charts` collection.

Either way MongoDB keeps a small record per chart (timeframe, size, R2 keys). Charts saved before R2 was enabled keep working.

### Setting up R2

1. Cloudflare dashboard → **R2 object storage** → create a bucket (e.g. `trade-journal-charts`). Leave public access off.
2. Bucket → **Settings** → **CORS policy**, add (use your own Vercel domain):

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://your-app.vercel.app"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```

3. R2 → **Manage API tokens** → create a token with **Object Read & Write**, limited to that bucket. Copy the Access Key ID and Secret Access Key (the secret is shown once).
4. Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET` in `.env.local` and in Vercel, then redeploy. DB Status shows "Cloudflare R2" once it is active.

Add one by tapping a slot, dropping a file on it, or pasting a screenshot with Ctrl+V (it fills the slot you last tapped, otherwise the first empty one).


## Login

The whole app (every page and every API route) is behind a single-user login at `/login`. Credentials come only from environment variables, never from the code:

| Variable | What it is |
| --- | --- |
| `AUTH_USERNAME` | Your username (not case-sensitive) |
| `AUTH_PASSWORD` | Your password |
| `AUTH_SECRET` | A long random string that signs the login cookie |

After signing in you stay logged in for 1 day (24 hours) on that device (an HTTP-only, signed cookie). Changing `AUTH_USERNAME`, `AUTH_PASSWORD` or `AUTH_SECRET` signs out every device. If any of the three is missing, the app stays locked. The log-out button is the arrow icon in the header.

The proxy (`src/proxy.ts`) redirects signed-out visitors to the login page, and every API route checks the session again itself. Chart images are cached privately in your browser only.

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
3. Under **Environment Variables**, add `DATABASE_URL`, `MONGODB_URI` and optionally `MONGODB_DB`, the four `R2_*` variables, `NEON_LIMIT_MB`, `NEON_OVERFLOW_MB`, `MONGO_LIMIT_MB`.
4. Deploy.

The Neon Vercel integration can also inject `DATABASE_URL` automatically if you prefer.

## API

| Method | Route | Notes |
| --- | --- | --- |
| GET | `/api/trades` | JSON list (with chart metadata). Accepts every filter as a query param. Add `format=` `xlsx`, `pdf`, `docx`, `csv` or `json` for a download. |
| POST | `/api/trades` | Create. Body is the trade fields; `tradeDate` (YYYY-MM-DD) and `direction` (Buy/Sell) are required, everything else is optional. |
| GET | `/api/trades/:id?source=neon\|mongo` | One trade with its charts. |
| PUT | `/api/trades/:id?source=neon\|mongo` | Update (full replace of the fields). |
| DELETE | `/api/trades/:id?source=neon\|mongo` | Delete, including its charts. |
| POST | `/api/charts/presign` | `{ tradeId, mime, thumbMime }` → chart id and two presigned R2 PUT URLs. `501` when R2 is not configured. |
| POST | `/api/charts/complete` | `{ id, tradeId, tf, mime, thumbMime, width, height }` after both PUTs. Verifies the objects and records the chart. |
| POST | `/api/charts` | Multipart upload through the app: `tradeId`, `tf` (4H/1H/15m/5m), `file`, `thumb`, `width`, `height`. Stores in R2 if configured, else MongoDB. |
| GET | `/api/charts/:id[?size=thumb]` | The image. Cached for a year. |
| DELETE | `/api/charts/:id` | Remove one chart. |
| GET | `/api/storage` | Usage of both databases, chart storage, and which one receives new trades. |
