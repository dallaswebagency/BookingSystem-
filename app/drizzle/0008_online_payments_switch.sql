-- Online card payments are off by default; the platform admin switches them on per company.
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "online_payments" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Companies that already connected Stripe keep taking cards.
UPDATE "companies" SET "online_payments" = true WHERE coalesce("settings"->'payment'->>'stripeSecretKey', '') <> '';
