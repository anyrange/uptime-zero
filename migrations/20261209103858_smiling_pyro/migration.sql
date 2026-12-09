ALTER TABLE `monitors` ADD `type` text DEFAULT 'http' NOT NULL;--> statement-breakpoint
ALTER TABLE `monitors` ADD `pingToken` text;--> statement-breakpoint
ALTER TABLE `monitors` ADD `graceMinutes` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `monitors` ADD `lastPingAt` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `monitors_ping_token_idx` ON `monitors` (`pingToken`);