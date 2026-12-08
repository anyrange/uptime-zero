CREATE TABLE `channels` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`config` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `deliveries` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`channelId` text NOT NULL,
	`monitorId` text NOT NULL,
	`status` text NOT NULL,
	`at` integer NOT NULL,
	`cause` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`nextAttemptAt` integer NOT NULL,
	CONSTRAINT `fk_deliveries_channelId_channels_id_fk` FOREIGN KEY (`channelId`) REFERENCES `channels`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_deliveries_monitorId_monitors_id_fk` FOREIGN KEY (`monitorId`) REFERENCES `monitors`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `monitor_channels` (
	`monitorId` text NOT NULL,
	`channelId` text NOT NULL,
	CONSTRAINT `monitor_channels_pk` PRIMARY KEY(`monitorId`, `channelId`),
	CONSTRAINT `fk_monitor_channels_monitorId_monitors_id_fk` FOREIGN KEY (`monitorId`) REFERENCES `monitors`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_monitor_channels_channelId_channels_id_fk` FOREIGN KEY (`channelId`) REFERENCES `channels`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY,
	`checkRetentionDays` integer NOT NULL,
	`incidentRetentionDays` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `deliveries_due_idx` ON `deliveries` (`nextAttemptAt`);--> statement-breakpoint
CREATE INDEX `monitor_channels_channel_idx` ON `monitor_channels` (`channelId`);