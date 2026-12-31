# 03 · Data model

> Open points are marked with ❓ (see also `07-decisions.md`).

## Core idea

- The **order** follows the sale end to end, including **every payment** (upfront, partial, final).
- The **cash book** receives the **sale only when the order is completed** (delivered **and** fully paid), as one entry with the total. Deposits do **not** enter the cash book before that.
- **Delivered but not completed** orders form the **collections** list.
- Receipts are stored **item by item**, so the personal items can be told apart from the business ones.

## Glossary (UI pt-BR → code)

| UI (pt-BR) | Code | Notes |
|---|---|---|
| Cliente | `Customer` | |
| Pedido | `Order` | |
| Pagamento do pedido | `OrderPayment` | deposit, partial or final |
| Sinal | `deposit` | anything paid when the order is logged |
| Em aberto / A cobrar / Finalizado / Cancelado | `open` / `delivered` / `completed` / `cancelled` | order status |
| Período (manhã/tarde/noite) | `period` (`morning`/`afternoon`/`evening`) | |
| Lançamento | `LedgerEntry` | cash-book entry |
| Entrada / Saída | `income` / `expense` | |
| Estorno | `reversal` | |
| Nota fiscal | `Receipt` | |
| Item da nota | `ReceiptItem` | |
| Pessoal / Ateliê | `is_personal = 1` / `0` | |
| Ação pendente | `PendingAction` | bot interpretation awaiting confirmation |

## General rules

- **Money:** `INTEGER` cents (`18000` = R$ 180,00).
- **Timestamps:** `TEXT` ISO 8601 in UTC. **Calendar dates** (delivery, purchase): `YYYY-MM-DD`.
- **IDs:** `TEXT`, ULID (sortable by creation time).
- Every table has `created_at` and `updated_at`, except `ledger_entries`, whose rows never change, and `processed_messages`: they only have `created_at`.
- **The database enforces the basics** with `CHECK`s: allowed values, integer cents above zero, real calendar dates. Business rules that span rows live in `domain/`.

## Tables

### `customers`
| Column | Type | Notes |
|---|---|---|
| id | text PK | |
| name | text, unique | required; compared ignoring case and extra spaces (accents count: "Julia" ≠ "Júlia"). Two people with the same name need something to tell them apart ("Carla Souza") |
| phone | text, unique, nullable | E.164 (`+5548999998888`); shown in "A cobrar". Required for a new customer; `null` only in older records, and the next order asks for it |
| notes | text, nullable | |

### `orders`
| Column | Type | Notes |
|---|---|---|
| id | text PK | |
| customer_id | FK → customers | |
| description | text | free text: "Bolo + 100 docinhos" (no line items; delivery fee included) |
| due_date | text | `YYYY-MM-DD` |
| due_period | text | `morning` \| `afternoon` \| `evening` |
| status | text | see lifecycle |
| delivered_at | text, nullable | |
| completed_at | text, nullable | delivered + fully paid |
| cancelled_at | text, nullable | |
| source | text | `bot` \| `app` |
| raw_message | text, nullable | original message (audit and parser tests); **never exported to fixtures** |

### `order_payments`
| Column | Type | Notes |
|---|---|---|
| id | text PK | |
| order_id | FK → orders | |
| amount_cents | integer | always positive |
| paid_on | text | `YYYY-MM-DD` |
| kind | text | `deposit` \| `partial` \| `final` |
| source | text | `bot` \| `app` |

A payment can be corrected freely **while the order is not completed**, because it has not touched the cash book yet. After completion, use **Correct a completed order** below.

### `ledger_entries` (cash book)
| Column | Type | Notes |
|---|---|---|
| id | text PK | |
| type | text | `income` \| `expense` |
| amount_cents | integer | always positive; see **Signed amounts** |
| occurred_on | text | `YYYY-MM-DD` |
| category | text | see categories |
| description | text | |
| order_id | FK → orders, nullable | set on sale entries |
| receipt_id | FK → receipts, nullable | set when it came from a receipt; added in part 3 with `receipts` |
| kind | text | `regular` \| `sale` \| `reversal` |
| reverses_id | FK → ledger_entries, unique, nullable | when `kind = reversal`; an entry can be reversed only once |
| is_personal | integer (bool) | personal expense: recorded, excluded from business profit |
| source | text | `bot` \| `app` \| `system` |

**Categories**
- Business expense: `ingredients`, `packaging`, `gas_energy`, `delivery`, `equipment`, `other`
- Personal expense: `personal` (always `is_personal = 1`)
- Income: `sale` (created by the system on completion), `other`

Entries are **never deleted or edited**: database triggers block `UPDATE`, `DELETE` and `INSERT OR REPLACE`. Mistake? Reversal (`reversal`) + a new entry.

**Signed amounts:** a reversal copies `type`, `amount_cents`, `category`, `is_personal`, `order_id` and `occurred_on` from the entry it reverses, and counts as **negative** in every metric. The pair cancels out in the original month; `created_at` shows when the correction was made.

### `receipts`
| Column | Type | Notes |
|---|---|---|
| id | text PK | |
| store | text, nullable | |
| purchased_on | text | `YYYY-MM-DD` |
| total_cents | integer | total printed on the receipt |
| attachment_key | text | photo key in R2; the photo is deleted after 30 days, the receipt and its items stay |
| source | text | `bot` \| `app` |

### `receipt_items`
| Column | Type | Notes |
|---|---|---|
| id | text PK | |
| receipt_id | FK → receipts | |
| position | integer | number shown in the bot's list (1, 2, 3…) |
| description | text | "Leite condensado 395g" |
| quantity | real, nullable | |
| amount_cents | integer | item amount after discounts |
| is_personal | integer (bool) | set by her (the LLM only suggests) |
| category | text | business category or `personal` |

**From receipt to cash book:** on confirm, items are grouped by (`is_personal`, `category`) and each group becomes **one** expense `ledger_entry` with `receipt_id`. E.g. one receipt → *Ingredients R$ 82,50* + *Packaging R$ 15,90* + *Personal R$ 43,90*.

**Reconciliation:** Σ `receipt_items` must equal `total_cents`. Receipt-level discounts are spread proportionally across items. If it doesn't match, the bot shows the difference and she decides (fix it or book the difference as an adjustment).

Keeping items (not just totals) enables later insights, such as how much she spends on condensed milk per month, or whether prices went up.

### `pending_actions` (bot confirmations)
| Column | Type | Notes |
|---|---|---|
| id | text PK | |
| chat_id | integer | Telegram chat: each person answers their own questions |
| intent | text | `create_order`, `complete_order`, `register_payment`, `cancel_order`, `create_expense`, `scan_receipt`… |
| payload | text (JSON) | what is known so far and the current question, validated by Zod |
| question_id | text | the current question; its buttons carry it, and each new question gets another |
| asked_at | text, nullable | when Telegram delivered that question; an answer sent before it does not count |
| message_id | text, unique | idempotency |
| status | text | `pending` \| `confirmed` \| `discarded` \| `expired` |
| expires_at | text | 24 h after the last question |

### `processed_messages`
Ids of the bot messages already handled, so one delivered twice counts once. `reply` (JSON) holds the answer until it goes out, and then becomes `null`.

### `llm_usage`
One row per São Paulo day: `calls` (for the daily limit), `input_tokens` and `output_tokens`.

## Order lifecycle

```
            delivered and fully paid
  open ─────────────────────────────► completed
   │  \                                   ▲
   │   \ delivered, still owed            │ she confirms it is paid
   │    └──────────► delivered ───────────┘
   │                 (to collect)
   └──► cancelled   (from open, or from delivered with nothing paid)
```

| Status | UI (pt-BR) | Meaning |
|---|---|---|
| `open` | Em aberto | logged, not delivered yet |
| `delivered` | **A cobrar** | delivered, money still owed |
| `completed` | Finalizado | delivered and fully paid; the sale is in the cash book |
| `cancelled` | Cancelado | did not happen |

## Derived values

```
received(order) = Σ order_payments.amount_cents
```

There is no order total and no balance: the system stores only what she reports.

## Transition rules

**Register a payment** (`open` or `delivered`): recorded as `partial`; the status does not change. A payment made when the order is logged is the `deposit`, and one made while completing is the `final`.

Every write to an order or its payments also updates the order row, checking that it has not changed since it was read (ADR 044).

**Complete** (`→ completed`): when the order is delivered and **she confirms it is fully paid**. From `open`, it is marked as delivered at the same moment. The system never infers this from amounts. Requires `received > 0`. In one atomic `db.batch()`:
1. `status = completed`, `completed_at = now`;
2. create **one** `ledger_entry`: `income`, `kind = sale`, `category = sale`, `amount = received`, `order_id`, `occurred_on = completion date`.

**Correct a completed order** (app only): she edits the amount received and saves. The order stays `completed`. In one atomic `db.batch()`:
1. update `order_payments` to the correct amounts (a payment registered by mistake can be removed, but `received` must stay above zero);
2. create a `reversal` of the current sale entry;
3. create a new `sale` entry with the new `received` and the **same `occurred_on`** as the original.

If the amount did not change, the cash book is not touched. Example: 180 booked, corrected to 170 → `+180 −180 +170` = R$ 170 in the month.

**Reopen a completed order** (app only, when it was not actually paid): reverse the sale entry; status goes back to `delivered` and `delivered_at` is kept. Completing it again books the sale on the **new** completion date.

**Deliver, not fully paid** (`→ delivered`): when she says money is still owed.

**Edit** (any status except `cancelled`): customer, description, date or period. The cash book is not touched: a sale already booked keeps the description it had.

**Cancel** (`open`, or `delivered` with nothing paid): ask for confirmation, set `cancelled`, keep `order_payments` as history. Deposits never entered the cash book, so **the cash book is untouched**. If she keeps the deposit, she can log it as `other` income.

## Metrics

All cash-book sums use signed amounts (reversals subtract).

- **To collect:** `delivered` orders with customer, phone and `received` (or "nothing registered"). No balance and no due date.
- **Deposits on hand:** Σ `received` of `open` and `delivered` orders (money received for sales not yet completed). Shown separately on the dashboard.
- **Monthly sales:** Σ income with `category = sale` and `occurred_on` in the month (by completion date).
- **Number of sales:** completed orders, counted from the same entries: a sale counts 1 and its reversal −1. A corrected order is still one sale, in its original month; a reopened one is none.
- **Average ticket:** monthly sales ÷ number of sales. With no sales there is no average.
- **Customers:** everyone registered, with or without orders.
- **Monthly profit (business):** Σ income − Σ expenses in the month, excluding `is_personal`.
- **Monthly personal spending:** Σ expenses with `is_personal`, shown separately and for information only.
