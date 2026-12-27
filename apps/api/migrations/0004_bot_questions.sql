CREATE TABLE `llm_usage` (
	`day` text PRIMARY KEY NOT NULL,
	`calls` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "llm_usage_day_check" CHECK("llm_usage"."day" IS date("llm_usage"."day"))
);
--> statement-breakpoint
ALTER TABLE `pending_actions` ADD `chat_id` integer NOT NULL;--> statement-breakpoint
ALTER TABLE `pending_actions` ADD `question_id` text NOT NULL;--> statement-breakpoint
ALTER TABLE `pending_actions` ADD `asked_at` text;--> statement-breakpoint
CREATE INDEX `pending_actions_chat_id_idx` ON `pending_actions` (`chat_id`);--> statement-breakpoint
ALTER TABLE `processed_messages` ADD `reply` text;