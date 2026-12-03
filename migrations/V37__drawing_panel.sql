-- A drawing lives in the one chart panel it was drawn in (`panel` = the panel's
-- id in its layout's document): a second chart of the same market starts clean.
-- Rows from before have no panel: every panel of their chart shows them until
-- the first panel of the saved layout to open that chart takes them.
ALTER TABLE drawing ADD COLUMN panel TEXT NOT NULL DEFAULT '';
