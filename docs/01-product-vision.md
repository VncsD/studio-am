# 01 · Product vision

## Problem

The user is a pastry chef who serves every customer over WhatsApp (Business account). Orders, delivery dates, deposits and expenses are scattered across chats, memory and notes. That makes it hard to:

- remember what has to be delivered, and when;
- know who still owes money (**chasing payments is a big part of her work**);
- know whether the business made a profit this month.

## User

- **A single person**: the pastry chef, on an **iPhone**.
- She lives in chat apps, so logging something must be as easy as sending a message.
- Non-technical: the interface must be simple, in **Brazilian Portuguese**, with little typing.

## Core features

### 1. Order scheduling and reminders

- Log orders **by chatting with the bot on Telegram** (free text or a pasted customer message), parsed by an LLM and **confirmed** by her.
- Create and edit orders **directly in the app (PWA)**.
- An order is **descriptive** ("Bolo + 100 docinhos") with a **date + period** (morning/afternoon/evening). She never agrees on exact times.
- Agenda by day and week, with each order's status: **open → to collect → completed** (or cancelled).
- **Collections:** a list of delivered orders not yet fully paid, showing **the amount already registered** (or that there is none). The app never calculates what is owed or says when to charge. She contacts each customer herself, in her own words.
- **Cancel an order** (rare), with confirmation. The deposit is disregarded and never touches the cash book.
- Reminders:
  - **Daily bot summary at 08:00**: today's orders and the ones due in the next 48 hours;
  - **`.ics` feed** subscribed in the iPhone Calendar, with an alert **48 hours before** each order;
  - **Web push** from the PWA (optional, later).

### 2. Bookkeeping helper (simple cash book)

- Log **expenses**: groceries/ingredients, packaging, gas/energy, delivery, equipment, other.
- **A sale enters the cash book only when the order is completed** (delivered and fully paid), as one automatic entry with the total. Deposits are tracked on the order, not in the cash book.
- Log **other income** manually when needed.
- Log via the bot (text or a **photo of the grocery receipt**) or in the app.
- **Keep personal and business spending apart**, item by item within the same receipt. Personal expenses are recorded but excluded from profit.
- **Dashboard** in the app: completed sales vs. expenses, monthly profit, spending by category, **to collect**, **deposits on hand** (received for orders not yet completed), orders per month and average ticket.
- **Expense summary via the bot, only when she asks**: the current month so far, with business and personal apart. Later: several months together.

### Customers (lightweight)

- Just **name + phone** (a new customer needs a phone; it shows up in "A cobrar").
- Created automatically when an order is logged ("pra Carla" → find or create Carla).
- Editable in the app. CSV import comes later.

## Main flows

### Log an order via the bot
1. She sends: *"Carla, bolo + 100 docinhos, sábado à tarde, 90 reais"*. The amount is what has **already been paid**. If she doesn't mention one, the bot asks whether anything has been paid.
2. The bot replies with a summary (already paid: R$ 90) and the options **confirm / edit / cancel**, which she answers by text or emoji.
3. On confirm: the order is created (**open**), the customer is created if new, and the payment, if any, is recorded **on the order**.
4. The order shows up in the agenda and in the `.ics` feed.

### Close an order
1. She sends: *"Entregue pedido da Carla bolo + 100 docinhos, 90 reais"* (the amount is what was **paid now**) or just *"Entregue pedido da Carla"*. The bot always asks about payment: whether more money came in, and whether the order is fully paid.
2. She says it is fully paid → order **completed**, and the **R$ 180 sale enters the cash book**.
3. She says money is still owed → order goes **to collect** and appears in the collections list.
4. When the customer pays later (*"Carla pagou os 90"*) → the bot records it and asks if that settles the order; if so, it is completed and the sale is booked.

### Log expenses from a receipt photo (personal vs. business)
She buys groceries for home and for the business on the same receipt.
1. She sends a photo of the receipt.
2. The LLM extracts store, date, total and **the item list**, and suggests which items look personal.
3. The bot shows a numbered list; she replies with the **personal** items ("3, 5 e 7", "nenhum", "todos").
4. The bot shows the split: *Ateliê R$ 98,40 · Pessoal R$ 43,90*. She confirms.
5. On confirm: the receipt is stored (items for good, photo in R2 for 30 days) and separate expense entries are booked. Personal spending is recorded but **does not affect business profit**.

### Cancel an order (rare)
1. She cancels in the app or via the bot (*"cancela o bolo da Carla de sábado"*).
2. The system asks for confirmation. The deposit is disregarded; since it never entered the cash book, nothing has to be reversed.
3. The order leaves the agenda, the `.ics` feed and the metrics.

## Out of scope (for now)

- Talking to customers automatically (the bot talks **only to her**).
- Multiple users or turning this into a product for other bakers.
- Invoicing, bank integration, Pix.
- Recipe costing (future idea).
- Native App Store app.
