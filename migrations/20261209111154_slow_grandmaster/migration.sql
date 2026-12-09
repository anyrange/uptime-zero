CREATE TABLE `incident_monitors` (
	`incidentId` text NOT NULL,
	`monitorId` text NOT NULL,
	CONSTRAINT `incident_monitors_pk` PRIMARY KEY(`incidentId`, `monitorId`),
	CONSTRAINT `fk_incident_monitors_incidentId_incidents_id_fk` FOREIGN KEY (`incidentId`) REFERENCES `incidents`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_incident_monitors_monitorId_monitors_id_fk` FOREIGN KEY (`monitorId`) REFERENCES `monitors`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `incident_updates` (
	`id` text PRIMARY KEY,
	`incidentId` text NOT NULL,
	`state` text NOT NULL,
	`message` text NOT NULL,
	`createdAt` integer NOT NULL,
	CONSTRAINT `fk_incident_updates_incidentId_incidents_id_fk` FOREIGN KEY (`incidentId`) REFERENCES `incidents`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `incidents` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`impact` text NOT NULL,
	`state` text NOT NULL,
	`postmortemUrl` text,
	`startedAt` integer NOT NULL,
	`resolvedAt` integer,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `maintenance_monitors` (
	`windowId` text NOT NULL,
	`monitorId` text NOT NULL,
	CONSTRAINT `maintenance_monitors_pk` PRIMARY KEY(`windowId`, `monitorId`),
	CONSTRAINT `fk_maintenance_monitors_windowId_maintenance_windows_id_fk` FOREIGN KEY (`windowId`) REFERENCES `maintenance_windows`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_maintenance_monitors_monitorId_monitors_id_fk` FOREIGN KEY (`monitorId`) REFERENCES `monitors`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `maintenance_windows` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`schedule` text NOT NULL,
	`endsAt` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `check_days` ADD `maintenance` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `checks` ADD `maintenance` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `monitors` ADD `dayMaintenance` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `incident_monitors_monitor_idx` ON `incident_monitors` (`monitorId`);--> statement-breakpoint
CREATE INDEX `incident_updates_incident_idx` ON `incident_updates` (`incidentId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `incidents_started_idx` ON `incidents` (`startedAt`);--> statement-breakpoint
CREATE INDEX `incidents_resolved_idx` ON `incidents` (`resolvedAt`);--> statement-breakpoint
CREATE INDEX `maintenance_monitors_monitor_idx` ON `maintenance_monitors` (`monitorId`);--> statement-breakpoint
CREATE INDEX `maintenance_windows_ends_idx` ON `maintenance_windows` (`endsAt`);