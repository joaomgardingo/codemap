CREATE TABLE orders (
  id uuid PRIMARY KEY,
  cart_id uuid NOT NULL,
  email text NOT NULL,
  total_cents integer NOT NULL,
  status text NOT NULL, -- 'pending' | 'paid' | 'failed'
  paid_at timestamptz
);
