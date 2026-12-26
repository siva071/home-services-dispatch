export const schema = `
CREATE TABLE IF NOT EXISTS users (
  id    serial PRIMARY KEY,
  name  text NOT NULL,
  phone text NOT NULL,
  role  text NOT NULL CHECK (role IN ('customer','worker','admin'))
);
CREATE TABLE IF NOT EXISTS services (
  id    serial PRIMARY KEY,
  name  text NOT NULL UNIQUE,
  price integer NOT NULL CHECK (price >= 0)      -- rupees
);
CREATE TABLE IF NOT EXISTS areas (
  id   serial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  lat  double precision NOT NULL,
  lng  double precision NOT NULL
);
CREATE TABLE IF NOT EXISTS workers (
  user_id     integer PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  area_id     integer NOT NULL REFERENCES areas,
  base_rating numeric(2,1) NOT NULL DEFAULT 4.5,
  rating      numeric(2,1) NOT NULL DEFAULT 4.5,
  online      boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS worker_services (
  worker_id  integer REFERENCES workers ON DELETE CASCADE,
  service_id integer REFERENCES services ON DELETE CASCADE,
  PRIMARY KEY (worker_id, service_id)
);
CREATE TABLE IF NOT EXISTS orders (
  id               serial PRIMARY KEY,
  customer_id      integer NOT NULL REFERENCES users,
  service_id       integer NOT NULL REFERENCES services,
  area_id          integer NOT NULL REFERENCES areas,
  address          text NOT NULL,
  day              date NOT NULL,
  slot             smallint NOT NULL CHECK (slot BETWEEN 0 AND 3),
  price            integer NOT NULL,
  status           text NOT NULL DEFAULT 'unassigned'
                   CHECK (status IN ('offered','assigned','started','done','unassigned','cancelled')),
  worker_id        integer REFERENCES workers,
  offer_expires_at timestamptz,
  round            integer NOT NULL DEFAULT 1,   -- goes up when the admin restarts the search
  stars            smallint CHECK (stars BETWEEN 1 AND 5),
  created_at       timestamptz NOT NULL DEFAULT now()
);
-- The database itself refuses to give one worker two jobs at the same time.
CREATE UNIQUE INDEX IF NOT EXISTS one_job_per_slot ON orders (worker_id, day, slot)
  WHERE status IN ('offered','assigned','started');
CREATE INDEX IF NOT EXISTS orders_customer ON orders (customer_id);
CREATE INDEX IF NOT EXISTS orders_expiry ON orders (offer_expires_at) WHERE status = 'offered';

CREATE TABLE IF NOT EXISTS offers (             -- everyone who was asked, and what they said
  id         serial PRIMARY KEY,
  order_id   integer NOT NULL REFERENCES orders ON DELETE CASCADE,
  worker_id  integer NOT NULL REFERENCES workers,
  round      integer NOT NULL,
  score      integer NOT NULL,
  distance   numeric(6,1) NOT NULL,
  result     text NOT NULL DEFAULT 'pending'
             CHECK (result IN ('pending','accepted','rejected','expired','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, round, worker_id)
);
CREATE TABLE IF NOT EXISTS order_events (
  id       serial PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders ON DELETE CASCADE,
  note     text NOT NULL,
  at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_order ON order_events (order_id);
CREATE TABLE IF NOT EXISTS settings (
  id            integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  w_distance    integer NOT NULL DEFAULT 5 CHECK (w_distance BETWEEN 0 AND 10),
  w_load        integer NOT NULL DEFAULT 3 CHECK (w_load BETWEEN 0 AND 10),
  w_rating      integer NOT NULL DEFAULT 2 CHECK (w_rating BETWEEN 0 AND 10),
  offer_seconds integer NOT NULL DEFAULT 60 CHECK (offer_seconds BETWEEN 10 AND 600),
  auto_accept   boolean NOT NULL DEFAULT true
);
INSERT INTO settings (id) VALUES (1) ON CONFLICT DO NOTHING;

-- Added later: automatic sample orders. Runs once on databases made before this change,
-- and turns on direct assignment there.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 'settings' AND column_name = 'auto_left') THEN
    ALTER TABLE settings ADD COLUMN auto_left integer NOT NULL DEFAULT 0;   -- sample orders still to come
    ALTER TABLE settings ADD COLUMN auto_last timestamptz NOT NULL DEFAULT 'epoch';
    ALTER TABLE settings ALTER COLUMN auto_accept SET DEFAULT true;
    UPDATE settings SET auto_accept = true;
  END IF;
  -- Later still: orders come from the customers, one within every 5 minutes, switched on from the start.
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 'settings' AND column_name = 'auto_next') THEN
    ALTER TABLE settings ADD COLUMN auto_next timestamptz NOT NULL DEFAULT now();   -- when the next one is due
    ALTER TABLE settings ADD COLUMN auto_gap integer NOT NULL DEFAULT 300;          -- longest wait, in seconds
    ALTER TABLE settings DROP COLUMN auto_last;
    UPDATE settings SET auto_left = 100;
  END IF;
END $$;

-- Demo orders saved as "0 km" get a dummy distance too (see assign.js). Later runs find nothing to change.
UPDATE offers SET distance = 0.4 + ((hashint4(order_id * 1000 + worker_id)::bigint & 1023) % 25) / 10.0 WHERE distance < 0.4;

-- When a job was given to its worker. In the demo the worker is free again a few minutes later (sample.js).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS assigned_at timestamptz;

-- Vendors are companies that own workers. A vendor is a user with the role 'vendor'.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'users'::regclass AND conname = 'users_role_check'
             AND pg_get_constraintdef(oid) NOT LIKE '%vendor%') THEN
    ALTER TABLE users DROP CONSTRAINT users_role_check;
    ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('customer','worker','admin','vendor'));
  END IF;
END $$;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS vendor_id integer REFERENCES users;

-- Vendor app: when a job was finished (for earnings), and workers a vendor removed (kept for old orders).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS completed_at timestamptz;
UPDATE orders SET completed_at = coalesce(assigned_at, created_at) WHERE status = 'done' AND completed_at IS NULL;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS removed boolean NOT NULL DEFAULT false;

-- The vendor who has the vendor app open right now. Demo orders go to them (see auto.js).
ALTER TABLE settings ADD COLUMN IF NOT EXISTS auto_vendor integer;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS auto_vendor_seen timestamptz;

-- Vendors the admin removed. The row stays so that old orders still show who did them.
ALTER TABLE users ADD COLUMN IF NOT EXISTS removed boolean NOT NULL DEFAULT false;

-- A vendor's own on/off switch. Orders are assigned automatically to online vendors only.
ALTER TABLE users ADD COLUMN IF NOT EXISTS vendor_online boolean NOT NULL DEFAULT true;

-- Opening the vendor app starts the demo orders by itself (see vendorOpened in auto.js).
ALTER TABLE users ADD COLUMN IF NOT EXISTS vendor_seen timestamptz;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS auto_start boolean NOT NULL DEFAULT true;

-- When every vendor is offline, orders may go straight to the workers (the admin can turn this off).
ALTER TABLE settings ADD COLUMN IF NOT EXISTS direct_when_offline boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION all_vendors_offline() RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT NOT EXISTS (SELECT 1 FROM users v JOIN workers w ON w.vendor_id = v.id AND NOT w.removed
    WHERE v.role = 'vendor' AND NOT v.removed AND v.vendor_online)
$$;
CREATE OR REPLACE FUNCTION vendor_gets_orders(vendor integer) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT vendor IS NULL
    OR EXISTS (SELECT 1 FROM users v WHERE v.id = vendor AND v.vendor_online)
    OR ((SELECT direct_when_offline FROM settings) AND all_vendors_offline())
$$;
`;
