-- The bot moved to Telegram (ADR 064): the source `whatsapp` becomes `bot`.
-- SQLite cannot change a CHECK, so the three tables that have it are created again and copied.
-- Written by hand. The copies point to each other from the start and the old tables are dropped
-- children first, so no foreign key is ever broken. The rename at the end fixes the references.
CREATE TABLE `__new_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`customer_id` text NOT NULL,
	`description` text NOT NULL,
	`due_date` text NOT NULL,
	`due_period` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`delivered_at` text,
	`completed_at` text,
	`cancelled_at` text,
	`source` text NOT NULL,
	`raw_message` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "orders_due_date_check" CHECK("__new_orders"."due_date" IS date("__new_orders"."due_date")),
	CONSTRAINT "orders_due_period_check" CHECK("__new_orders"."due_period" IN ('morning', 'afternoon', 'evening')),
	CONSTRAINT "orders_status_check" CHECK("__new_orders"."status" IN ('open', 'delivered', 'completed', 'cancelled')),
	CONSTRAINT "orders_source_check" CHECK("__new_orders"."source" IN ('bot', 'app'))
);
--> statement-breakpoint
INSERT INTO `__new_orders` (`rowid`, `id`, `customer_id`, `description`, `due_date`, `due_period`, `status`, `delivered_at`, `completed_at`, `cancelled_at`, `source`, `raw_message`, `created_at`, `updated_at`)
SELECT `rowid`, `id`, `customer_id`, `description`, `due_date`, `due_period`, `status`, `delivered_at`, `completed_at`, `cancelled_at`, replace(`source`, 'whatsapp', 'bot'), `raw_message`, `created_at`, `updated_at`
FROM `orders` ORDER BY `rowid`;
--> statement-breakpoint
CREATE TABLE `__new_order_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`paid_on` text NOT NULL,
	`kind` text NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `__new_orders`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "order_payments_amount_cents_check" CHECK(typeof("__new_order_payments"."amount_cents") = 'integer' AND "__new_order_payments"."amount_cents" > 0),
	CONSTRAINT "order_payments_paid_on_check" CHECK("__new_order_payments"."paid_on" IS date("__new_order_payments"."paid_on")),
	CONSTRAINT "order_payments_kind_check" CHECK("__new_order_payments"."kind" IN ('deposit', 'partial', 'final')),
	CONSTRAINT "order_payments_source_check" CHECK("__new_order_payments"."source" IN ('bot', 'app'))
);
--> statement-breakpoint
INSERT INTO `__new_order_payments` (`rowid`, `id`, `order_id`, `amount_cents`, `paid_on`, `kind`, `source`, `created_at`, `updated_at`)
SELECT `rowid`, `id`, `order_id`, `amount_cents`, `paid_on`, `kind`, replace(`source`, 'whatsapp', 'bot'), `created_at`, `updated_at`
FROM `order_payments` ORDER BY `rowid`;
--> statement-breakpoint
CREATE TABLE `__new_ledger_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`kind` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`occurred_on` text NOT NULL,
	`category` text NOT NULL,
	`description` text NOT NULL,
	`is_personal` integer DEFAULT false NOT NULL,
	`order_id` text,
	`reverses_id` text,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `__new_orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reverses_id`) REFERENCES `__new_ledger_entries`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ledger_entries_amount_cents_check" CHECK(typeof("__new_ledger_entries"."amount_cents") = 'integer' AND "__new_ledger_entries"."amount_cents" > 0),
	CONSTRAINT "ledger_entries_occurred_on_check" CHECK("__new_ledger_entries"."occurred_on" IS date("__new_ledger_entries"."occurred_on")),
	CONSTRAINT "ledger_entries_kind_check" CHECK("__new_ledger_entries"."kind" IN ('regular', 'sale', 'reversal')),
	CONSTRAINT "ledger_entries_source_check" CHECK("__new_ledger_entries"."source" IN ('bot', 'app', 'system')),
	CONSTRAINT "ledger_entries_category_check" CHECK(("__new_ledger_entries"."type" = 'income' AND "__new_ledger_entries"."category" IN ('sale', 'other')) OR ("__new_ledger_entries"."type" = 'expense' AND "__new_ledger_entries"."category" IN ('ingredients', 'packaging', 'gas_energy', 'delivery', 'equipment', 'other', 'personal'))),
	CONSTRAINT "ledger_entries_personal_check" CHECK("__new_ledger_entries"."is_personal" IN (0, 1) AND "__new_ledger_entries"."is_personal" = ("__new_ledger_entries"."category" = 'personal')),
	CONSTRAINT "ledger_entries_sale_check" CHECK(("__new_ledger_entries"."kind" = 'reversal' OR ("__new_ledger_entries"."kind" = 'sale') = ("__new_ledger_entries"."category" = 'sale')) AND ("__new_ledger_entries"."category" <> 'sale' OR "__new_ledger_entries"."order_id" IS NOT NULL)),
	CONSTRAINT "ledger_entries_reversal_check" CHECK(("__new_ledger_entries"."kind" = 'reversal') = ("__new_ledger_entries"."reverses_id" IS NOT NULL))
);
--> statement-breakpoint
INSERT INTO `__new_ledger_entries` (`rowid`, `id`, `type`, `kind`, `amount_cents`, `occurred_on`, `category`, `description`, `is_personal`, `order_id`, `reverses_id`, `source`, `created_at`)
SELECT `rowid`, `id`, `type`, `kind`, `amount_cents`, `occurred_on`, `category`, `description`, `is_personal`, `order_id`, `reverses_id`, replace(`source`, 'whatsapp', 'bot'), `created_at`
FROM `ledger_entries` ORDER BY `rowid`;
--> statement-breakpoint
DROP TABLE `ledger_entries`;
--> statement-breakpoint
DROP TABLE `order_payments`;
--> statement-breakpoint
DROP TABLE `orders`;
--> statement-breakpoint
ALTER TABLE `__new_orders` RENAME TO `orders`;
--> statement-breakpoint
ALTER TABLE `__new_order_payments` RENAME TO `order_payments`;
--> statement-breakpoint
ALTER TABLE `__new_ledger_entries` RENAME TO `ledger_entries`;
--> statement-breakpoint
CREATE INDEX `orders_customer_id_idx` ON `orders` (`customer_id`);
--> statement-breakpoint
CREATE INDEX `orders_due_date_idx` ON `orders` (`due_date`);
--> statement-breakpoint
CREATE INDEX `orders_status_idx` ON `orders` (`status`);
--> statement-breakpoint
CREATE INDEX `order_payments_order_id_idx` ON `order_payments` (`order_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `ledger_entries_reverses_id_unique` ON `ledger_entries` (`reverses_id`);
--> statement-breakpoint
CREATE INDEX `ledger_entries_occurred_on_idx` ON `ledger_entries` (`occurred_on`);
--> statement-breakpoint
CREATE INDEX `ledger_entries_order_id_idx` ON `ledger_entries` (`order_id`);
--> statement-breakpoint
CREATE TRIGGER `ledger_entries_no_update` BEFORE UPDATE ON `ledger_entries`
BEGIN
	SELECT RAISE(ABORT, 'ledger_entries is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `ledger_entries_no_delete` BEFORE DELETE ON `ledger_entries`
BEGIN
	SELECT RAISE(ABORT, 'ledger_entries is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `ledger_entries_no_replace` BEFORE INSERT ON `ledger_entries`
WHEN EXISTS (
	SELECT 1 FROM `ledger_entries` WHERE `rowid` = NEW.`rowid` OR `id` = NEW.`id` OR `reverses_id` = NEW.`reverses_id`
)
BEGIN
	SELECT RAISE(ABORT, 'ledger_entries is append-only: entry already exists or is already reversed');
END;
--> statement-breakpoint
DROP INDEX `pending_actions_wa_message_id_unique`;
--> statement-breakpoint
ALTER TABLE `pending_actions` RENAME COLUMN `wa_message_id` TO `message_id`;
--> statement-breakpoint
CREATE UNIQUE INDEX `pending_actions_message_id_unique` ON `pending_actions` (`message_id`);
