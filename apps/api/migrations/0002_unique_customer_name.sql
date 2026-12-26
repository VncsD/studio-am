-- Written by hand: drizzle-kit splits an index expression at its commas and generates invalid SQL.
-- Keep it equal to nameKey() in src/db/schema.ts.
CREATE UNIQUE INDEX `customers_name_unique` ON `customers` (lower(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(trim(`name`), 'Á', 'á'), 'À', 'à'), 'Â', 'â'), 'Ã', 'ã'), 'É', 'é'), 'Ê', 'ê'), 'Í', 'í'), 'Ó', 'ó'), 'Ô', 'ô'), 'Õ', 'õ'), 'Ú', 'ú'), 'Ü', 'ü'), 'Ç', 'ç')));
