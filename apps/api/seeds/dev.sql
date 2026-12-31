-- Fictional data for local development. Every name, order and phone number is made up
-- (area code 00 does not exist). Run it with `pnpm db:reset`.
--
-- Days are offsets from today in São Paulo (UTC-3): 0 is today, -2 is two days ago. That way the
-- screens always have something for "today", whenever the seed runs.

WITH seed(id, name, phone, notes) AS (VALUES
  ('01JG0000000000000000000C01', 'Carla',   '+5500900000001', NULL),
  ('01JG0000000000000000000C02', 'João',    '+5500900000002', NULL),
  ('01JG0000000000000000000C03', 'Renata',  '+5500900000003', NULL),
  ('01JG0000000000000000000C04', 'Paula',   '+5500900000004', 'Prefere entrega à noite'),
  ('01JG0000000000000000000C05', 'Lívia',   NULL,             NULL),
  ('01JG0000000000000000000C06', 'Marcos',  '+5500900000006', NULL),
  ('01JG0000000000000000000C07', 'Sônia',   '+5500900000007', NULL),
  ('01JG0000000000000000000C08', 'Beatriz', '+5500900000008', NULL),
  -- No orders yet: here so that typing "Carla" finds two people.
  ('01JG0000000000000000000C09', 'Carla Souza', '+5500900000009', NULL)
)
INSERT INTO customers (id, name, phone, notes, created_at, updated_at)
SELECT id, name, phone, notes,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM seed;

-- `due`: delivery day. Past orders were delivered (and completed) on that same day.
WITH seed(id, customer, description, due, period, status, source) AS (VALUES
  -- Today
  ('01JG0000000000000000000D01', 'C02', 'Bolo de cenoura',               0, 'morning',   'open',      'app'),
  ('01JG0000000000000000000D02', 'C08', '24 cupcakes',                   0, 'morning',   'completed', 'app'),
  ('01JG0000000000000000000D03', 'C01', 'Bolo + 100 docinhos',           0, 'afternoon', 'open',      'bot'),
  -- Coming up
  ('01JG0000000000000000000D04', 'C03', 'Torta de limão',                1, 'morning',   'open',      'app'),
  ('01JG0000000000000000000D05', 'C04', '200 brigadeiros',               2, 'evening',   'open',      'bot'),
  ('01JG0000000000000000000D06', 'C02', '50 beijinhos',                  3, 'afternoon', 'cancelled', 'app'),
  ('01JG0000000000000000000D07', 'C05', 'Bolo de dois andares',          5, 'afternoon', 'open',      'app'),
  ('01JG0000000000000000000D08', 'C01', 'Bolo de aniversário de 15 anos', 12, 'evening', 'open',      'bot'),
  -- Overdue: should have been delivered yesterday
  ('01JG0000000000000000000D17', 'C05', 'Bolo de coco',                 -1, 'afternoon', 'open',      'app'),
  -- To collect
  ('01JG0000000000000000000D09', 'C06', 'Bolo de chocolate',            -2, 'afternoon', 'delivered', 'bot'),
  ('01JG0000000000000000000D10', 'C07', '50 docinhos',                  -3, 'morning',   'delivered', 'app'),
  -- Completed in the last months
  ('01JG0000000000000000000D11', 'C03', 'Bolo red velvet',              -8, 'afternoon', 'completed', 'app'),
  ('01JG0000000000000000000D12', 'C04', 'Bolo + 60 brigadeiros',       -15, 'evening',   'completed', 'bot'),
  ('01JG0000000000000000000D13', 'C01', '100 docinhos sortidos',       -26, 'morning',   'completed', 'app'),
  ('01JG0000000000000000000D14', 'C08', 'Torta de morango',            -40, 'afternoon', 'completed', 'app'),
  ('01JG0000000000000000000D15', 'C06', 'Bolo de casamento',           -58, 'morning',   'completed', 'app'),
  ('01JG0000000000000000000D16', 'C07', 'Bolo de fubá',                -75, 'morning',   'completed', 'app')
)
INSERT INTO orders (id, customer_id, description, due_date, due_period, status,
  delivered_at, completed_at, cancelled_at, source, created_at, updated_at)
SELECT id, '01JG0000000000000000000' || customer, description,
  date('now', '-3 hours', due || ' days'), period, status,
  CASE WHEN status IN ('delivered', 'completed') THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now', due || ' days') END,
  CASE WHEN status = 'completed' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now', due || ' days') END,
  CASE WHEN status = 'cancelled' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END,
  source,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now', min(due - 7, -1) || ' days'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM seed;

-- Orders without a line here have nothing paid: D01, D07 and D10.
WITH seed(id, order_id, amount_cents, paid, kind) AS (VALUES
  ('01JG0000000000000000000P01', 'D02',  4500,  -4, 'deposit'),
  ('01JG0000000000000000000P02', 'D02',  4500,   0, 'final'),
  ('01JG0000000000000000000P03', 'D03',  9000,  -5, 'deposit'),
  ('01JG0000000000000000000P04', 'D04',  6000,  -3, 'deposit'),
  ('01JG0000000000000000000P05', 'D05', 11000,  -2, 'deposit'),
  ('01JG0000000000000000000P06', 'D06',  4000,  -4, 'deposit'),
  ('01JG0000000000000000000P07', 'D08', 20000,  -1, 'deposit'),
  ('01JG0000000000000000000P08', 'D09',  7000,  -9, 'deposit'),
  ('01JG0000000000000000000P09', 'D11',  8000, -14, 'deposit'),
  ('01JG0000000000000000000P10', 'D11',  8000,  -8, 'final'),
  ('01JG0000000000000000000P11', 'D12',  9000, -20, 'deposit'),
  ('01JG0000000000000000000P12', 'D12',  8000, -15, 'final'),
  ('01JG0000000000000000000P13', 'D13', 12000, -30, 'deposit'),
  ('01JG0000000000000000000P14', 'D14',  5500, -45, 'deposit'),
  ('01JG0000000000000000000P15', 'D14',  5500, -40, 'final'),
  ('01JG0000000000000000000P16', 'D15', 40000, -65, 'deposit'),
  ('01JG0000000000000000000P17', 'D15', 20000, -60, 'partial'),
  ('01JG0000000000000000000P18', 'D15', 20000, -58, 'final'),
  ('01JG0000000000000000000P19', 'D16',  6000, -75, 'final'),
  ('01JG0000000000000000000P20', 'D17',  5000,  -6, 'deposit')
)
INSERT INTO order_payments (id, order_id, amount_cents, paid_on, kind, source, created_at, updated_at)
SELECT id, '01JG0000000000000000000' || order_id, amount_cents,
  date('now', '-3 hours', paid || ' days'), kind, 'app',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now', paid || ' days'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now', paid || ' days')
FROM seed;

-- Older sales, about a year of them, so that the charts have something to show. One payment each.
WITH RECURSIVE seed(n) AS (VALUES (1) UNION ALL SELECT n + 1 FROM seed WHERE n < 45)
INSERT INTO orders (id, customer_id, description, due_date, due_period, status, delivered_at,
  completed_at, source, created_at, updated_at)
SELECT printf('01JG0000000000000000000H%02d', n), printf('01JG0000000000000000000C%02d', 1 + n % 8),
  'Encomenda antiga', date('now', '-3 hours', day), 'morning', 'completed',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now', day), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', day), 'app',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now', day), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', day)
FROM (SELECT n, printf('-%d days', 85 + n * 8 + n * n % 13) AS day FROM seed);

INSERT INTO order_payments (id, order_id, amount_cents, paid_on, kind, source, created_at, updated_at)
SELECT replace(id, 'H', 'Q'), id, 6000 + 500 * (substr(id, -2) * 17 % 41), due_date, 'final', 'app',
  completed_at, completed_at
FROM orders WHERE description = 'Encomenda antiga';

-- D12 was completed with R$ 180 and later corrected to R$ 170: the first sale and its reversal.
INSERT INTO ledger_entries (id, type, kind, amount_cents, occurred_on, category, description,
  order_id, source, created_at)
SELECT '01JG0000000000000000000A12', 'income', 'sale', 18000, date(completed_at, '-3 hours'), 'sale',
  description, id, 'system', completed_at
FROM orders WHERE id = '01JG0000000000000000000D12';

INSERT INTO ledger_entries (id, type, kind, amount_cents, occurred_on, category, description,
  order_id, reverses_id, source, created_at)
SELECT '01JG0000000000000000000B12', type, 'reversal', amount_cents, occurred_on, category,
  description, order_id, id, 'system', strftime('%Y-%m-%dT%H:%M:%fZ', created_at, '+1 day')
FROM ledger_entries WHERE id = '01JG0000000000000000000A12';

-- One sale per completed order, with the total received. The corrected one was booked a day later.
INSERT INTO ledger_entries (id, type, kind, amount_cents, occurred_on, category, description,
  order_id, source, created_at)
SELECT replace(o.id, 'D', 'E'), 'income', 'sale', sum(p.amount_cents), date(o.completed_at, '-3 hours'),
  'sale', o.description, o.id, 'system',
  CASE WHEN o.id LIKE '%D12' THEN strftime('%Y-%m-%dT%H:%M:%fZ', o.completed_at, '+1 day') ELSE o.completed_at END
FROM orders o JOIN order_payments p ON p.order_id = o.id
WHERE o.status = 'completed'
GROUP BY o.id;
