CREATE TABLE `checks` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`monitorId` text NOT NULL,
	`checkedAt` integer NOT NULL,
	`ok` integer NOT NULL,
	`statusCode` integer,
	`latencyMs` integer,
	`error` text,
	CONSTRAINT `fk_checks_monitorId_monitors_id_fk` FOREIGN KEY (`monitorId`) REFERENCES `monitors`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `incidents` (
	`id` text PRIMARY KEY,
	`monitorId` text NOT NULL,
	`startedAt` integer NOT NULL,
	`resolvedAt` integer,
	`cause` text NOT NULL,
	CONSTRAINT `fk_incidents_monitorId_monitors_id_fk` FOREIGN KEY (`monitorId`) REFERENCES `monitors`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `monitors` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`method` text NOT NULL,
	`intervalMinutes` integer NOT NULL,
	`timeoutMs` integer NOT NULL,
	`public` integer NOT NULL,
	`paused` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`lastCheckedAt` integer,
	`lastLatencyMs` integer,
	`lastError` text,
	`nextCheckAt` integer DEFAULT 0 NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `checks_monitor_checked_idx` ON `checks` (`monitorId`,`checkedAt`);--> statement-breakpoint
CREATE INDEX `checks_checked_idx` ON `checks` (`checkedAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `incidents_open_idx` ON `incidents` (`monitorId`) WHERE "incidents"."resolvedAt" IS NULL;--> statement-breakpoint
CREATE INDEX `incidents_started_idx` ON `incidents` (`startedAt`);--> statement-breakpoint
CREATE INDEX `monitors_due_idx` ON `monitors` (`paused`,`nextCheckAt`);