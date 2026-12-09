CREATE TABLE `api_tokens` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`prefix` text NOT NULL,
	`hash` text NOT NULL,
	`createdAt` integer NOT NULL,
	`lastUsedAt` integer
);
--> statement-breakpoint
CREATE TABLE `cloudflare_access` (
	`id` integer PRIMARY KEY,
	`teamDomain` text NOT NULL,
	`aud` text NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_tokens_hash_idx` ON `api_tokens` (`hash`);