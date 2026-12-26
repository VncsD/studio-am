CREATE TABLE `customers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`phone` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customers_phone_unique` ON `customers` (`phone`);--> statement-breakpoint
CREATE TABLE `ledger_entries` (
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
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reverses_id`) REFERENCES `ledger_entries`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ledger_entries_amount_cents_check" CHECK(typeof("ledger_entries"."amount_cents") = 'integer' AND "ledger_entries"."amount_cents" > 0),
	CONSTRAINT "ledger_entries_occurred_on_check" CHECK("ledger_entries"."occurred_on" IS date("ledger_entries"."occurred_on")),
	CONSTRAINT "ledger_entries_kind_check" CHECK("ledger_entries"."kind" IN ('regular', 'sale', 'reversal')),
	CONSTRAINT "ledger_entries_source_check" CHECK("ledger_entries"."source" IN ('whatsapp', 'app', 'system')),
	CONSTRAINT "ledger_entries_category_check" CHECK(("ledger_entries"."type" = 'income' AND "ledger_entries"."category" IN ('sale', 'other')) OR ("ledger_entries"."type" = 'expense' AND "ledger_entries"."category" IN ('ingredients', 'packaging', 'gas_energy', 'delivery', 'equipment', 'other', 'personal'))),
	CONSTRAINT "ledger_entries_personal_check" CHECK("ledger_entries"."is_personal" IN (0, 1) AND "ledger_entries"."is_personal" = ("ledger_entries"."category" = 'personal')),
	CONSTRAINT "ledger_entries_sale_check" CHECK(("ledger_entries"."kind" = 'reversal' OR ("ledger_entries"."kind" = 'sale') = ("ledger_entries"."category" = 'sale')) AND ("ledger_entries"."category" <> 'sale' OR "ledger_entries"."order_id" IS NOT NULL)),
	CONSTRAINT "ledger_entries_reversal_check" CHECK(("ledger_entries"."kind" = 'reversal') = ("ledger_entries"."reverses_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ledger_entries_reverses_id_unique` ON `ledger_entries` (`reverses_id`);--> statement-breakpoint
CREATE INDEX `ledger_entries_occurred_on_idx` ON `ledger_entries` (`occurred_on`);--> statement-breakpoint
CREATE INDEX `ledger_entries_order_id_idx` ON `ledger_entries` (`order_id`);--> statement-breakpoint
CREATE TABLE `order_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`paid_on` text NOT NULL,
	`kind` text NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "order_payments_amount_cents_check" CHECK(typeof("order_payments"."amount_cents") = 'integer' AND "order_payments"."amount_cents" > 0),
	CONSTRAINT "order_payments_paid_on_check" CHECK("order_payments"."paid_on" IS date("order_payments"."paid_on")),
	CONSTRAINT "order_payments_kind_check" CHECK("order_payments"."kind" IN ('deposit', 'partial', 'final')),
	CONSTRAINT "order_payments_source_check" CHECK("order_payments"."source" IN ('whatsapp', 'app'))
);
--> statement-breakpoint
CREATE INDEX `order_payments_order_id_idx` ON `order_payments` (`order_id`);--> statement-breakpoint
CREATE TABLE `orders` (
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
	CONSTRAINT "orders_due_date_check" CHECK("orders"."due_date" IS date("orders"."due_date")),
	CONSTRAINT "orders_due_period_check" CHECK("orders"."due_period" IN ('morning', 'afternoon', 'evening')),
	CONSTRAINT "orders_status_check" CHECK("orders"."status" IN ('open', 'delivered', 'completed', 'cancelled')),
	CONSTRAINT "orders_source_check" CHECK("orders"."source" IN ('whatsapp', 'app'))
);
--> statement-breakpoint
CREATE INDEX `orders_customer_id_idx` ON `orders` (`customer_id`);--> statement-breakpoint
CREATE INDEX `orders_due_date_idx` ON `orders` (`due_date`);--> statement-breakpoint
CREATE INDEX `orders_status_idx` ON `orders` (`status`);--> statement-breakpoint
CREATE TABLE `pending_actions` (
	`id` text PRIMARY KEY NOT NULL,
	`intent` text NOT NULL,
	`payload` text NOT NULL,
	`wa_message_id` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "pending_actions_status_check" CHECK("pending_actions"."status" IN ('pending', 'confirmed', 'discarded', 'expired'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pending_actions_wa_message_id_unique` ON `pending_actions` (`wa_message_id`);--> statement-breakpoint
CREATE TABLE `processed_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL
);
