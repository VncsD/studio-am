# 05 · Design

## Brand in this repository

- App name on screen: **Studio AM**. The project and the repository stay `studio_am`.
- The real business logo and name are **not** in this repository (public portfolio). The repo ships a **placeholder** mark: `docs/assets/placeholder-logo.svg`.
- The real logo lives in a **git-ignored `brand/` folder** on the developer's machine. At build time, PWA icons come from the placeholder, or from `brand/` when `USE_BRAND=1` (production only). `brand/` must hold exactly one `.svg` or `.png` with "logo" in its name; otherwise that build fails.
- The palette below was derived from the real brand colors. Colors alone are not a brand asset, so they are safe to publish.

## Principles

- **Mobile first, iPhone first:** one-handed use between batches.
- **Little typing:** big buttons, periods by tap (Manhã/Tarde/Noite), date shortcuts.
- **Readable in the kitchen:** at least AA contrast; inputs at 16px or more (prevents iOS zoom).
- **Feels like her brand**, not a generic admin panel.

## Palette

The brand colors are light. As text or button fills on a light background they **fail contrast**, so each one gets a darker "text" shade.

| Token | Hex | Use | Contrast on white |
|---|---|---|---|
| `brand-teal` | `#58AFAD` | decoration, large icons | 2.6 (no text) |
| `primary` | `#2E7472` | buttons, links, emphasis text | 5.4 ✅ |
| `primary-strong` | `#245B5A` | headings, hover/pressed | 7.7 ✅ |
| `primary-soft` | `#EAF5F4` | selected cards, chips | n/a |
| `brand-lavender` | `#857BAB` | decoration | 3.9 (large text only) |
| `lavender-text` | `#5E548A` | lavender text/icons | 6.8 ✅ |
| `lavender-soft` | `#EFEDF6` | backgrounds | n/a |
| `brand-peach` | `#F2A98D` | decoration, highlights | 1.9 (no text) |
| `peach-text` | `#94401F` | peach text/icons | 6.9 ✅ (6.3 on `peach-soft`) |
| `peach-soft` | `#FDF0EA` | backgrounds | n/a |
| `background` | `#FFFBF7` | app background (light cream) | n/a |
| `surface` | `#FFFFFF` | cards | n/a |
| `foreground` | `#2B2A33` | body text | 14.2 ✅ |
| `muted-foreground` | `#6B6875` | secondary text | n/a |
| `border` | `#E8E3DE` | borders | n/a |
| `danger` | `#B42318` | destructive actions only (cancel) | ✅ |

### Order status colors

| Status | Color | Why |
|---|---|---|
| Em aberto (`open`) | lavender (`lavender-soft` + `lavender-text`) | neutral, "in the queue" |
| **A cobrar** (`delivered`) | peach (`peach-soft` + `peach-text`) | draws attention without alarm |
| Finalizado (`completed`) | teal (`primary-soft` + `primary`) | main color = "done" |
| Cancelado (`cancelled`) | gray | faded |

### Charts (Recharts)

Categorical scale: `#2E7472` (teal), `#857BAB` (lavender), `#E0876A` (mid peach), `#6B6875` (gray). Income in teal, number of sales in lavender, expenses in peach, personal spending in gray.

## Typography

- **Headings:** Montserrat (600/700): geometric, close to the brand lettering.
- **Body and numbers:** Inter (400/500), with `font-variant-numeric: tabular-nums` on money so columns line up.
- Self-hosted via `@fontsource/*` (no Google Fonts requests).

## Components

**shadcn/ui + Tailwind**, with the tokens above as CSS variables. Components are copied into the project and customized (rounded corners, `radius` ~12px).

Alternatives considered: Konsta UI (native iOS look, fewer components) and Mantine (complete, but outside Tailwind).

## PWA icon

Generated from `brand/` (real mark, not committed) or from the placeholder. Sizes: 180×180 (apple-touch-icon), 192×192 and 512×512 (maskable), on the cream background.

## Signature

Screen headers are a solid `primary` band with a **scalloped lower edge**, like cake icing. Cards are white on cream. No fake status bar.

## Screens

The menu has five options: **Início**, **Pedidos**, **A cobrar**, **Novo** and **Ajustes**.

1. **Início (Home)**, `/`: the totals of the year (sales in R$, number of sales) and of customers, a year selector, and one card with two charts: number of sales (line) above revenue (bars), with the same months. Tapping a month highlights it in both and shows its exact numbers and average ticket. Expenses come later in part 3.
2. **Pedidos (Orders)**, `/orders`: the order list by day, starting today, with the days of the week on top.
3. **A cobrar (To collect)**, `/receivables` (an order opened from it is `/receivables/<id>`): customer, order, phone, amount already registered (or none), link to the order. She contacts the customer herself.
4. **Pedido (Order)**, opened from a list: details, payments, deliver, complete, cancel; correct or reopen a completed order.
5. **Novo pedido (New order)**, `/new-order`: customer (typing lists the matching ones, with their phones), WhatsApp (asked, and required, when the customer is new or has no phone), description, date + period, amount already paid (optional).
6. **Caixa (Cash book)**: entries (filter Ateliê / Pessoal / Todos), new expense, receipts with items.
7. **Ajustes (Settings)**, `/settings`: subscribe to the calendar or copy its link; later, CSV export.
8. **Clientes (Customers)**, `/settings/customers`, opened from Ajustes: everyone, with their phone. **Editar cliente** (`/settings/customers/<id>`) fixes the name or the phone; an order also links to it.

## Breakpoints

Mobile first: the base classes are the phone, `md:` and `lg:` change it for wider screens. The private prototype has every screen in the three sizes.

| | Phone | Tablet (`md`, 768px) | Desktop (`lg`, 1024px) |
|---|---|---|---|
| Menu | bottom | narrow bar on the left | wide bar on the left, "Novo pedido" as the main button, count of orders to collect |
| Pedidos, A cobrar | one column | cards in two columns | list on the left, open order on the right |
| Pedido | its own screen | its own screen | beside the list |
| Forms | one column | two columns | two columns |
| Confirmations | bottom sheet | centered window | centered window |

An iPad held sideways is 1024px or more, so it gets the desktop layout.

## Theme

Light theme only. No dark mode.
