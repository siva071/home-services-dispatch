# Home services dispatch

A customer places an order, and the app assigns the best worker automatically.

- `frontend`: Next.js and React
- `vendor-app`: the separate vendor website, also Next.js
- `backend`: Node.js and Express
- Database: PostgreSQL (tables are in `backend/src/schema.js`)

## Run it

You need Node.js 20.12 or newer, and either Docker or your own PostgreSQL.

1. Start the database: `docker compose up -d`
   (With your own PostgreSQL, create an empty database, copy `backend/.env.example` to `backend/.env`,
   and set `DATABASE_URL` and `JWT_SECRET` there.)
2. Start the API:
   ```
   cd backend
   npm install
   npm run setup
   npm run dev
   ```
3. In a second terminal, start the website:
   ```
   cd frontend
   npm install
   npm run dev
   ```
4. Open http://localhost:3000

## Try the automatic assignment

1. Demo orders from the customers are on from the start. One arrives within every 5 minutes and goes to a worker who does that
   service. Log in as Admin to watch, stop them, or make them faster. They arrive while any logged-in screen is open,
   and stop after 100.
2. Or log in as Asha Rao and place your own order. It gets a worker at once.

To let workers accept or reject first, log in as Admin and untick "Assign directly, without asking the worker".
If they reject or don't reply in time, the next best worker is asked. If nobody is left, the order goes to the admin.

## Vendors

Vendors are companies that own workers. Every order goes to the best worker of any online vendor (vendors have an Online/Offline switch; if all are offline, orders go directly to workers), and shows which vendor that is.
Log in as a vendor to see its workers, orders and completed value, and to add workers. The admin adds new vendors, can add workers to any vendor, and can remove a vendor. Its jobs that have not started then go to other workers by themselves.

The vendor app is a separate website in `vendor-app`: Home, Orders (move a job to another worker), Workers (add, edit, remove),
Earnings, and the company name. New companies can register there while demo login is on.
Opening the vendor app starts the demo orders by itself. While a vendor has the app open, demo orders are for its services and go to its workers first. Orders that customers place
themselves always go to the best worker of any vendor.

It has no database of its own: it uses the main app's API, so both show the same data.
- On your computer: `cd vendor-app`, `npm install`, `npm run dev`, then open http://localhost:3001
- On Vercel: import this repository again as a second project with **Root Directory** `vendor-app`. If your main app has
  another address than home-services-dispatch.vercel.app, set `API_URL` to it.

## Change the sample data

The base area is Kalyan Nagar, Bangalore (`BASE_AREA`). Edit it, the services, prices, areas and workers in `backend/src/sample.js` before the first `npm run setup`.

## Deploy on Vercel

One Vercel project runs both parts: Next.js serves the website and passes `/api` to the Express app.

1. Import this repository in Vercel and set **Root Directory** to `frontend`.
2. Add the environment variables `JWT_SECRET` (random, 32+ characters) and `DEMO_LOGIN` (`true`).
3. In the project's Storage tab, add a PostgreSQL database such as Neon. This sets `DATABASE_URL`.
   Pick the Singapore region, which is where the app runs.
4. Redeploy. Tables and sample data are created on the first visit.

Requests that ran out of time move on whenever someone has the app open.

## Tests

`TEST_DATABASE_URL=postgres://... npm test` in `backend`, pointing at an empty test database.

## The 5 minute rule (demo)

A job is completed by itself 5 minutes after it was assigned. The worker is then free, and orders waiting for a worker are
assigned first. This runs only with `DEMO_LOGIN=true` (change `FREE_AFTER_MINUTES` in `backend/src/sample.js`).

## Before real customers use it

Distances include a dummy 0.4 to 2.8 km (see `backend/src/assign.js`). Replace it with real locations.

The login is for demos only: anyone can enter as anyone, including the admin. Add a real login
(for example phone OTP), then set `DEMO_LOGIN=false`. Payments and SMS or push alerts are not included.
