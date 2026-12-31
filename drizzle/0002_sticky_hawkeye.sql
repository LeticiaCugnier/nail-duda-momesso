ALTER TABLE `nail_clients` ADD `sessionVersion` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `nail_otp_challenges` ADD `windowStartedAt` datetime DEFAULT CURRENT_TIMESTAMP NOT NULL;--> statement-breakpoint
ALTER TABLE `nail_otp_challenges` ADD `sendCount` int DEFAULT 1 NOT NULL;