-- The public address moved to cleaningdigitalbooking.vercel.app. Logos uploaded before the move were saved with the old address.
UPDATE "companies" SET "config" = replace("config"::text, 'https://cleanbook-cyan.vercel.app/', 'https://cleaningdigitalbooking.vercel.app/')::jsonb WHERE "config"::text LIKE '%cleanbook-cyan.vercel.app/%';
--> statement-breakpoint
UPDATE "companies" SET "settings" = replace("settings"::text, 'https://cleanbook-cyan.vercel.app/', 'https://cleaningdigitalbooking.vercel.app/')::jsonb WHERE "settings"::text LIKE '%cleanbook-cyan.vercel.app/%';
--> statement-breakpoint
UPDATE "agencies" SET "logo_url" = replace("logo_url", 'https://cleanbook-cyan.vercel.app/', 'https://cleaningdigitalbooking.vercel.app/') WHERE "logo_url" LIKE '%cleanbook-cyan.vercel.app/%';
