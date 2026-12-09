CREATE TABLE `check_days` (
	`monitorId` text NOT NULL,
	`day` integer NOT NULL,
	`total` integer NOT NULL,
	`up` integer NOT NULL,
	`degraded` integer NOT NULL,
	CONSTRAINT `check_days_pk` PRIMARY KEY(`monitorId`, `day`),
	CONSTRAINT `fk_check_days_monitorId_monitors_id_fk` FOREIGN KEY (`monitorId`) REFERENCES `monitors`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `check_days_day_idx` ON `check_days` (`day`);