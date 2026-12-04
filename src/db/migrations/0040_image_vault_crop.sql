ALTER TABLE public.image_vault_catalog ADD COLUMN crop_left integer,
 ADD COLUMN crop_top integer, ADD COLUMN crop_units integer, ADD COLUMN crop_version uuid,
 ADD CONSTRAINT image_vault_crop_check CHECK (
 (crop_left IS NULL AND crop_top IS NULL AND crop_units IS NULL AND crop_version IS NULL)
 OR (crop_left IS NOT NULL AND crop_top IS NOT NULL AND crop_units IS NOT NULL AND crop_version IS NOT NULL
 AND crop_left >= 0 AND crop_top >= 0 AND crop_units > 0));
