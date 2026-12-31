CREATE TABLE `nail_appointments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clientId` int NOT NULL,
	`serviceIdsJson` text NOT NULL,
	`serviceNames` varchar(500) NOT NULL,
	`startsAt` datetime NOT NULL,
	`endsAt` datetime NOT NULL,
	`durationMinutes` int NOT NULL,
	`priceCents` int NOT NULL,
	`status` enum('pending','confirmed','cancelled') NOT NULL DEFAULT 'pending',
	`note` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `nail_appointments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `nail_calendar_blocks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`startsAt` datetime NOT NULL,
	`endsAt` datetime NOT NULL,
	`reason` varchar(200) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `nail_calendar_blocks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `nail_calendar_day_locks` (
	`day` varchar(10) NOT NULL,
	CONSTRAINT `nail_calendar_day_locks_day` PRIMARY KEY(`day`)
);
--> statement-breakpoint
CREATE TABLE `nail_clients` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(160),
	`email` varchar(320),
	`phone` varchar(32),
	`loginProvider` enum('google','phone') NOT NULL,
	`googleSubject` varchar(128),
	`cpfCiphertext` text,
	`cpfLookupHash` varchar(64),
	`phoneVerifiedAt` timestamp,
	`profileCompletedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `nail_clients_id` PRIMARY KEY(`id`),
	CONSTRAINT `nail_clients_google_subject_uq` UNIQUE(`googleSubject`),
	CONSTRAINT `nail_clients_phone_uq` UNIQUE(`phone`),
	CONSTRAINT `nail_clients_cpf_hash_uq` UNIQUE(`cpfLookupHash`)
);
--> statement-breakpoint
CREATE TABLE `nail_daily_summary_runs` (
	`day` varchar(10) NOT NULL,
	`acceptedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `nail_daily_summary_runs_day` PRIMARY KEY(`day`)
);
--> statement-breakpoint
CREATE TABLE `nail_otp_challenges` (
	`id` int AUTO_INCREMENT NOT NULL,
	`phone` varchar(32) NOT NULL,
	`codeHash` varchar(64) NOT NULL,
	`expiresAt` datetime NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`lastSentAt` datetime NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `nail_otp_challenges_id` PRIMARY KEY(`id`),
	CONSTRAINT `nail_otp_phone_uq` UNIQUE(`phone`)
);
--> statement-breakpoint
CREATE TABLE `nail_scheduled_task_links` (
	`taskKey` varchar(64) NOT NULL,
	`taskUid` varchar(128) NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `nail_scheduled_task_links_taskKey` PRIMARY KEY(`taskKey`),
	CONSTRAINT `nail_scheduled_task_links_taskUid_unique` UNIQUE(`taskUid`)
);
--> statement-breakpoint
CREATE TABLE `nail_services` (
	`id` varchar(64) NOT NULL,
	`name` varchar(120) NOT NULL,
	`category` enum('hands','feet') NOT NULL,
	`description` varchar(500) NOT NULL,
	`priceCents` int NOT NULL,
	`durationMinutes` int NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`sortOrder` int NOT NULL DEFAULT 0,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `nail_services_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `nail_studio_settings` (
	`id` int NOT NULL,
	`businessName` varchar(120) NOT NULL,
	`designerName` varchar(120) NOT NULL,
	`about` text NOT NULL,
	`address` varchar(300) NOT NULL,
	`hoursJson` text NOT NULL,
	`policiesJson` text NOT NULL,
	`pixKey` varchar(180) NOT NULL,
	`videosJson` text NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `nail_studio_settings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `nail_appointments_start_idx` ON `nail_appointments` (`startsAt`);--> statement-breakpoint
CREATE INDEX `nail_appointments_client_idx` ON `nail_appointments` (`clientId`,`startsAt`);--> statement-breakpoint
CREATE INDEX `nail_appointments_status_idx` ON `nail_appointments` (`status`);--> statement-breakpoint
CREATE INDEX `nail_calendar_blocks_range_idx` ON `nail_calendar_blocks` (`startsAt`,`endsAt`);--> statement-breakpoint
CREATE INDEX `nail_clients_name_idx` ON `nail_clients` (`name`);--> statement-breakpoint
CREATE INDEX `nail_clients_email_idx` ON `nail_clients` (`email`);--> statement-breakpoint
CREATE INDEX `nail_services_active_idx` ON `nail_services` (`active`,`sortOrder`);