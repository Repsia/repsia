CREATE TABLE customers (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE orders (
  id serial PRIMARY KEY,
  reference text NOT NULL UNIQUE,
  status text NOT NULL,
  customer_id integer NOT NULL REFERENCES customers (id)
);

CREATE TABLE order_lines (
  id serial PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders (id),
  sku text NOT NULL,
  quantity integer NOT NULL
);

CREATE TABLE audit_entries (
  id serial PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders (id) DEFERRABLE INITIALLY DEFERRED,
  action text NOT NULL
);

INSERT INTO customers (name) VALUES ('synthetic-seed-customer');
INSERT INTO orders (reference, status, customer_id) VALUES ('SYN-SEED', 'seeded', 1);
INSERT INTO order_lines (order_id, sku, quantity) VALUES (1, 'SKU-SEED', 1);
INSERT INTO audit_entries (order_id, action) VALUES (1, 'seeded');
