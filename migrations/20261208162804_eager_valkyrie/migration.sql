CREATE TABLE `status_page_monitors` (
	`pageId` text NOT NULL,
	`monitorId` text NOT NULL,
	CONSTRAINT `status_page_monitors_pk` PRIMARY KEY(`pageId`, `monitorId`),
	CONSTRAINT `fk_status_page_monitors_pageId_status_pages_id_fk` FOREIGN KEY (`pageId`) REFERENCES `status_pages`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_status_page_monitors_monitorId_monitors_id_fk` FOREIGN KEY (`monitorId`) REFERENCES `monitors`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `status_pages` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`enabled` integer NOT NULL,
	`logo` text,
	`showPoweredBy` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `status_page_monitors_monitor_idx` ON `status_page_monitors` (`monitorId`);--> statement-breakpoint
CREATE UNIQUE INDEX `status_pages_slug_idx` ON `status_pages` (`slug`);--> statement-breakpoint
ALTER TABLE `monitors` DROP COLUMN `public`;