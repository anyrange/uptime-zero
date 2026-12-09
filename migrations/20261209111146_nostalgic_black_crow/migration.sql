ALTER TABLE `settings` RENAME COLUMN `incidentRetentionDays` TO `outageRetentionDays`;--> statement-breakpoint
DROP INDEX IF EXISTS `incidents_open_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `incidents_started_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `incidents_monitor_started_idx`;