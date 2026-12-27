# 04 · Bot

> The bot talks to the user in **Brazilian Portuguese**. Example conversations below are kept in pt-BR on purpose, because that is the real input and output. All names and amounts are fictional.

## Principles

1. **The bot talks only to her.** Customers keep chatting with her on WhatsApp, and the bot never sees those chats.
2. **Nothing is saved without confirmation.** The LLM interprets, the bot shows a summary, and she confirms.
3. **Short, natural replies.** pt-BR, few emojis, amounts formatted as `R$ 180,00`.
4. **Ask only when ambiguous.** If the date is missing or several orders match, ask only for what is missing.
5. **Never assume money.** The bot always asks about payment when an order is logged and when it is closed, unless the message already says it. It never estimates a total or a balance.

## Answering the bot

Each question offers its options as **buttons** below the message (ADR 070). She taps one, or types **the text or the emoji** of it ("confirmar" or ✅). In the examples below, the lines after "Responda:" are the buttons.

- **A button only answers its own question.** Tapping one of an old question (answered, cancelled or expired) changes nothing, and the bot says so.

- **The code matches the answer, not the LLM**, ignoring case and spaces around it.
- **`editar`:** the bot asks what to change, she writes it, and the bot shows the new summary with the options again.
- **Anything else never counts as a confirmation.** The bot repeats the options.
- **One question at a time.** She must finish the current one (give what is missing, then confirm or cancel) before starting another. A new order sent meanwhile is not saved or sent to the LLM; the bot says so and repeats the question, and she sends it again afterwards:
```
her → "João, bolo de cenoura, segunda de manhã"
bot → Antes, preciso terminar o pedido da Carla. Depois me mande esse de novo.
      (repeats the summary and its options)
```
- **Typing "cancelar" always gives up on the question**, even when it is not among the options. The one exception is while cancelling an order, where it could mean either thing: the bot repeats the options, and the way out is "desistir" or "não".
- **One question at a time per person** (ADR 072): whoever else uses the bot has their own.
- When the question asks for free text (a name, a phone, the day, what to change), whatever she writes is taken as the answer, and the summary shows it before anything is saved. The day and what to change are read by the LLM, so another order sent at that moment does reach it. An answer about the day only sets the day and the period; if it is about another order, the bot asks her to finish this one first.
- A question left unanswered expires after 24 hours, so it never blocks the bot for good.

## When something fails

A message that fails is tried again for about 2 hours (`02-architecture.md`). She is told twice at most (ADR 071):

- **when it starts to fail**, that the bot is having a problem and will keep trying;
- **if it gives up**, that the message was not saved, so she can send it again or use the app.

If Telegram itself is down, neither can reach her.

## Intents (first bot release in bold)

| Intent | Example message |
|---|---|
| **`create_order`** | "Carla, bolo + 100 docinhos, sábado à tarde, 90 reais" (90 = already paid) |
| **`create_order` (pasted)** | a customer message copied from WhatsApp |
| **`complete_order`** | "Entregue pedido da Carla bolo + 100 docinhos, 90 reais" (90 = paid now) |
| **`register_payment`** | "Carla pagou os 90 que faltavam" |
| **`cancel_order`** | "cancela o bolo da Carla de sábado" |
| **`query_receivables`** | "quem tá me devendo?" |
| **`query_agenda`** | "quais pedidos tenho em aberto?", "o que tenho essa semana?", "tem pedido pra sábado?" |
| `scan_receipt` | photo of a grocery receipt |
| `create_expense` | "gastei 85 no mercado, leite condensado e morango" |
| `query_expenses` | "quanto gastei esse mês?" |
| `query_finance` | "quanto vendi em dezembro?" |
| `help` | "ajuda" / anything not understood |

## Periods

She never agrees on exact times, only **periods**: `manhã`, `tarde`, `noite`. The LLM extracts date + period ("sábado à tarde"). If the period is missing, the bot asks for it, with the options `manhã`, `tarde` and `noite`.

## Flows

### Create an order
```
her → "Carla, bolo + 100 docinhos, sábado à tarde, 90 reais"
bot → 🎂 Novo pedido
      • Bolo + 100 docinhos
      • Carla
      • sáb, 27/12 · tarde
      • Já pago: R$ 90,00

      Responda:
      ✅ confirmar
      ✏️ editar
      ❌ cancelar
```
- On confirm: creates the order (`open`) and, if something was paid, a `deposit` payment of R$ 90 **on the order**. **Nothing goes to the cash book yet.**
- No amount in the message → the bot asks before the summary:
```
bot → Já tem algum valor pago desse pedido?

      Responda:
      ✅ sim
      ❌ ainda não
```
  **sim** → she types the amount. **ainda não** → the summary says *"Nenhum valor pago"*.
- "pagou tudo, 180" → records R$ 180. She still confirms full payment when closing.

- **Which customer?** Before the summary, the bot looks up the name among the customers:
  - **one match** → that customer. Her confirmation of the summary covers it. If it is someone else, she answers **editar** and gives a different name.
  - **more than one** → it asks, showing the end of each phone:
```
bot → Encontrei mais de uma Carla. Qual delas?
      1. Carla · final 0001
      2. Carla Souza · final 0009
      3. É outra pessoa
```
  - **none, or "outra pessoa"** → a new customer. The bot asks for the phone, and for a fuller name if that one is taken.
  - A customer saved **without a phone** → the bot asks for it.

### Close an order with an amount
```
her → "Entregue pedido da Carla bolo + 100 docinhos, 90 reais"
bot → 📦 Pedido entregue
      • Bolo + 100 docinhos · Carla · sáb, 27/12
      • Já registrado: R$ 90,00
      • Recebido agora: R$ 90,00
      • Soma: R$ 180,00
      Ficou tudo pago?

      Responda:
      ✅ sim, finalizar
      ⏳ ainda falta
      ✏️ editar
      ❌ cancelar
```
- **sim, finalizar** → records the payment and **completes** (a R$ 180 sale enters the cash book).
- **ainda falta** → records the payment; the order becomes `delivered` (**to collect**).
- **editar** changes the amount received, the only thing to edit here.
- **Which order?** The code looks among the open and to-collect orders by the name, ignoring accents. The day and the description, if she says them, narrow it down. If several are left, or the day points to one and the description to another, the bot asks which one ("1. sáb, 27/12 · Carla · Bolo + 100 docinhos"). If none has that name, it says so.
- **The order changed in the app since the question** → nothing is saved, and the bot asks again with the order as it is now.

### Close an order without an amount
```
her → "Entregue pedido da Carla"
bot → 📦 Pedido da Carla entregue.
      Já registrado: R$ 90,00.
      Recebeu mais algum valor?

      Responda:
      💰 sim
      ✅ já estava pago
      ⏳ vai pagar depois
      ❌ cancelar
```
- **sim** → she types the amount, then the "Ficou tudo pago?" summary above.
- **já estava pago** → **completes** with the registered amount. If nothing is registered, the bot asks how much was paid.
- **vai pagar depois** → `delivered`, lands in **to collect**.

### Register a payment
"Carla pagou os 90" → the bot shows the payment and the new sum. For a delivered order it also asks *"Ficou tudo pago?"*; yes → **completed** and the sale is booked.

### Daily summary (08:00)
```
bot → ☀️ Bom dia! Pedidos de hoje (1)
      • tarde · Carla · Bolo + 100 docinhos · pago R$ 90,00
      Próximas 48h (1)
      • seg, manhã · João · Bolo de cenoura · nenhum valor pago
```
Sent every morning, only to her, when there is at least one open order today or in the next two days. See `02-architecture.md` for the cron.

### Correct a completed order (app only)
The bot does not edit completed orders. If she asks ("o pedido da Carla foi 170, não 180"), it tells her to use the app. Later, with a link to the order:
```
bot → Esse pedido já foi finalizado. Para corrigir, abra no app: <link>
```

### Cancel an order
```
her → "cancela o bolo da Carla de sábado"
bot → ❌ Cancelar pedido?
      • Bolo + 100 docinhos · Carla · sáb, 27/12
      • O sinal de R$ 90,00 será desconsiderado (não entra no caixa)

      Responda:
      ✅ sim, cancelar
      ❌ não
```

### Who owes me
"quem tá me devendo?" →
```
💸 A cobrar (2)
• Carla · (00) 90000-0001 · Bolo + 100 docinhos · já registrado: R$ 90,00
• João · (00) 90000-0002 · Bolo de cenoura · nenhum valor registrado
```
Read only, so it needs no confirmation. She contacts each customer herself, in her own words: neither the bot nor the app does it for her (ADR 051). The app shows the same list.

### Open orders
"quais pedidos tenho em aberto?" →
```
📋 Pedidos em aberto (3)
• ⚠️ atrasado · sáb, 26/12 · tarde · Carla · Bolo + 100 docinhos · pago R$ 90,00
• seg, 28/12 · manhã · João · Bolo de cenoura · nenhum valor pago
• sáb, 02/01 · noite · Marina · 50 brigadeiros · pago R$ 40,00
```
Read only. By date, so the late ones (still open after their day) come first. If she says a day or a period (this or next week, the weekend, this or next month), only the orders of those days; if she says a name, only that customer's. The code computes the days: "essa semana" goes from today to Sunday, and on a Sunday it is the week about to start.

### Receipt photo (personal vs. business)
```
her → [receipt photo]
bot → 🧾 Mercado · 26/12 · total R$ 142,30
      1. Leite condensado x4 ........ R$ 27,96
      2. Creme de leite x4 .......... R$ 19,96
      3. Detergente ................. R$ 3,49   (pessoal?)
      4. Morango 2 cx ............... R$ 24,00
      5. Shampoo .................... R$ 18,90  (pessoal?)
      …
      Quais itens são *pessoais*? Responda os números (ex.: 3, 5).
      Ou responda: os sugeridos, nenhum ou todos.
her → "3, 5 e 8"
bot → Resumo
      • Ateliê: R$ 98,40 (insumos R$ 82,50 · embalagem R$ 15,90)
      • Pessoal: R$ 43,90

      Responda:
      ✅ confirmar
      ✏️ editar
      ❌ cancelar
```
- The LLM **suggests** personal items (marked "pessoal?"), but she decides. **os sugeridos** accepts the suggestion.
- She can also answer in free text ("o shampoo e o detergente").
- If the items don't add up to the receipt total, the bot shows the difference before the summary.
- Blurry or cropped photo → the bot asks for another one.
- Long receipts: the list is split across messages if it exceeds Telegram's limit.
- Model: start with Claude Haiku (vision). If accuracy on real receipts is poor, switch only this intent to a larger model.

### Expense summary (only when she asks)
```
her → "quanto gastei esse mês?"
bot → 💸 Gastos de dezembro até hoje (27/12)
      • Ateliê: R$ 98,40 (insumos R$ 82,50 · embalagem R$ 15,90)
      • Pessoal: R$ 43,90
```
- The bot never sends it by itself (ADR 065). Read only, so it needs no confirmation.
- Covers the 1st of the current month up to today. Expenses only: no sales and no profit. Several months together may come later.

## LLM parsing

- **Claude Haiku** with **structured output**, using the Zod schemas from `packages/shared`.
- The prompt gets the current date in `America/Sao_Paulo` and the valid periods. The code, not the LLM, looks up the customer (ADR 073). The code also finds the order to close, pay or cancel (ADR 074).
- Output **always** goes through `schema.safeParse()` before becoming a pending action.
- The LLM returns "next Saturday" in structured form; **the code computes the actual date**, counting from the day she sent the message. The next one always counts: "sábado" said on a Saturday is a week later. A date ("dia 27") said on that very day is today.
- The LLM copies the amount as written; **the code turns it into cents**. If it is not clear, the bot asks.
- Prompts and pt-BR message texts live in `apps/api/src/bot/`.

## Parser regression suite

- `apps/api/test/fixtures/messages/`: **fictional** messages written in her style, plus the expected output. **Never real messages** (public repo).
- `apps/api/test/fixtures/receipts/`: **made-up or fully anonymized** receipt images.
- Run it with `pnpm bot:parser` on every prompt or model change. It calls the real API (about US$ 0.015 each time), so neither `pnpm test` nor the CI runs it.
- A message counts as right only when every field the bot uses is right. Target: 90%.
- After tuning the prompt with some examples, add new ones: only those tell whether it really improved.
- Last result (2026-12-27, Claude Haiku 5.5): 50 of 51 right (98%), twice in a row. The one mistake makes no difference: the bot asks the same question either way.
