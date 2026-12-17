ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "two_factor" jsonb;
--> statement-breakpoint
ALTER TABLE "super_admins" ADD COLUMN IF NOT EXISTS "two_factor" jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "error_log" (
  "id" serial PRIMARY KEY,
  "message" text NOT NULL,
  "path" text NOT NULL DEFAULT '',
  "digest" text,
  "count" integer NOT NULL DEFAULT 1,
  "first_at" timestamp with time zone NOT NULL DEFAULT now(),
  "last_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "error_log_key" ON "error_log" ("message", "path");
