ALTER TABLE `monitors` ADD `countedDay` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `monitors` ADD `dayTotal` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `monitors` ADD `dayUp` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `monitors` ADD `dayDegraded` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `incidents_monitor_started_idx` ON `incidents` (`monitorId`,`startedAt`);