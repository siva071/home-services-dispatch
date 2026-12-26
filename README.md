# Home services dispatch

A customer places an order, and the app assigns the best worker automatically.

- `frontend`: Next.js and React
- `backend`: Node.js and Express
- Database: PostgreSQL (tables are in `backend/db/schema.sql`)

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

1. Log in as Asha Rao and place an order. The screen shows which worker is being asked.
2. Open a second tab, log in as that worker, and accept or reject.
3. If they reject or don't reply in time, the next best worker is asked. If nobody is left, the order goes to the admin.

To skip the accept step, log in as Admin and tick "Assign directly, without asking the worker".

## Change the sample data

Edit services, prices, areas and workers in `backend/src/sample.js` before the first `npm run setup`.

## Deploy on Vercel

Make two Vercel projects from this repository:

| Project | Root directory | Environment variables |
| --- | --- | --- |
| API | `backend` | `DATABASE_URL`, `JWT_SECRET` (random, 32+ characters), `DEMO_LOGIN` |
| Website | `frontend` | `API_URL` (the address of the API project) |

Connect a PostgreSQL database, such as Neon from the Vercel Marketplace, to the API project. The
Singapore region is closest to the functions. Tables and sample data are created on the first visit.
Requests that ran out of time move on whenever someone has the app open.

## Tests

`TEST_DATABASE_URL=postgres://... npm test` in `backend`, pointing at an empty test database.

## Before real customers use it

The login is for demos only: anyone can enter as anyone, including the admin. Add a real login
(for example phone OTP), then set `DEMO_LOGIN=false`. Payments and SMS or push alerts are not included.
