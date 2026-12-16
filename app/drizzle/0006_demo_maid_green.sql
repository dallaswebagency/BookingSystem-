-- Rename the demo company to Maid Green Cleaning, with Petter as the owner (business email petter@maidgreen.com).
UPDATE "companies" SET "key" = 'maid-green-cleaning', "name" = 'Maid Green Cleaning',
  "config" = jsonb_set(jsonb_set(jsonb_set("config", '{id}', '"maid-green-cleaning"'), '{company,name}', '"Maid Green Cleaning"'), '{company,email}', '"petter@maidgreen.com"')
  WHERE "key" = 'sparkle-demo-cleaning' AND NOT EXISTS (SELECT 1 FROM "companies" WHERE "key" = 'maid-green-cleaning');
--> statement-breakpoint
UPDATE "users" SET "email" = 'petter@maidgreen.com', "first_name" = 'Petter', "last_name" = ''
  WHERE "role" = 'owner' AND "email" = 'demo@cleanbook.test' AND "company_id" = (SELECT "id" FROM "companies" WHERE "key" = 'maid-green-cleaning');
