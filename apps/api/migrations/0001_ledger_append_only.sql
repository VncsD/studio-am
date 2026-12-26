-- The cash book is append-only: corrections are reversal entries (docs/03-data-model.md).
-- Drizzle does not manage triggers. If a later migration recreates ledger_entries,
-- it must create these again, because dropping a table drops its triggers.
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
-- INSERT OR REPLACE deletes the conflicting row without firing the delete trigger.
CREATE TRIGGER `ledger_entries_no_replace` BEFORE INSERT ON `ledger_entries`
WHEN EXISTS (
	SELECT 1 FROM `ledger_entries` WHERE `rowid` = NEW.`rowid` OR `id` = NEW.`id` OR `reverses_id` = NEW.`reverses_id`
)
BEGIN
	SELECT RAISE(ABORT, 'ledger_entries is append-only: entry already exists or is already reversed');
END;
