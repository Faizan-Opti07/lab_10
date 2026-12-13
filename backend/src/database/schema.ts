/**
 * Tables are created on startup if they don't exist yet (idempotent).
 * Money is NUMERIC(10,2); the pool parses it back to a JS number.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS products (
  id               SERIAL PRIMARY KEY,
  name             TEXT          NOT NULL,
  category         TEXT          NOT NULL,
  description      TEXT          NOT NULL,
  price            NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  compare_at_price NUMERIC(10,2)          CHECK (compare_at_price >= 0),
  tag              TEXT          NOT NULL,
  image_url        TEXT          NOT NULL,
  stock            INTEGER       NOT NULL DEFAULT 0 CHECK (stock >= 0),
  rating           NUMERIC(2,1)  NOT NULL DEFAULT 0,
  review_count     INTEGER       NOT NULL DEFAULT 0,
  highlights       TEXT[]        NOT NULL DEFAULT '{}',
  use_case         TEXT          NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id              SERIAL PRIMARY KEY,
  order_number    TEXT          NOT NULL UNIQUE,
  first_name      TEXT          NOT NULL,
  last_name       TEXT          NOT NULL,
  email           TEXT          NOT NULL,
  address         TEXT          NOT NULL,
  city            TEXT          NOT NULL,
  shipping_method TEXT          NOT NULL,
  shipping_label  TEXT          NOT NULL,
  shipping_price  NUMERIC(10,2) NOT NULL,
  subtotal        NUMERIC(10,2) NOT NULL,
  discount        NUMERIC(10,2) NOT NULL DEFAULT 0,
  promo_code      TEXT,
  total           NUMERIC(10,2) NOT NULL,
  status          TEXT          NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'DELIVERED')),
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_email_idx ON orders (lower(email));

CREATE TABLE IF NOT EXISTS order_items (
  id         SERIAL PRIMARY KEY,
  order_id   INTEGER       NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id INTEGER       NOT NULL REFERENCES products (id),
  name       TEXT          NOT NULL,
  price      NUMERIC(10,2) NOT NULL,
  quantity   INTEGER       NOT NULL CHECK (quantity > 0),
  line_total NUMERIC(10,2) NOT NULL
);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items (order_id);

CREATE TABLE IF NOT EXISTS reviews (
  id         SERIAL PRIMARY KEY,
  rating     SMALLINT    NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    TEXT        NOT NULL,
  author     TEXT        NOT NULL,
  tag        TEXT        NOT NULL,
  product_id INTEGER     REFERENCES products (id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id            SERIAL PRIMARY KEY,
  email         TEXT        NOT NULL UNIQUE,
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

export const DROP_SQL = `
DROP TABLE IF EXISTS order_items, orders, reviews, newsletter_subscribers, products CASCADE;
`;
