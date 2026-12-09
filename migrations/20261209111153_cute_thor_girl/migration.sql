ALTER TABLE `incidents` RENAME TO `outages`;--> statement-breakpoint
CREATE UNIQUE INDEX `outages_open_idx` ON `outages` (`monitorId`) WHERE "outages"."resolvedAt" IS NULL;--> statement-breakpoint
CREATE INDEX `outages_started_idx` ON `outages` (`startedAt`);--> statement-breakpoint
CREATE INDEX `outages_monitor_started_idx` ON `outages` (`monitorId`,`startedAt`);