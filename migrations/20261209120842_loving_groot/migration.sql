CREATE TABLE `expiry_checks` (
	`kind` text NOT NULL,
	`target` text NOT NULL,
	`expiresAt` integer,
	`detail` text,
	`error` text,
	`checkedAt` integer DEFAULT 0 NOT NULL,
	`alertedDays` integer,
	CONSTRAINT `expiry_checks_pk` PRIMARY KEY(`kind`, `target`)
);
--> statement-breakpoint
ALTER TABLE `deliveries` ADD `expiry` text;--> statement-breakpoint
ALTER TABLE `monitors` ADD `checkExpiry` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `monitors` ADD `host` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `monitors` ADD `port` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `expiry_checks_checked_idx` ON `expiry_checks` (`checkedAt`);