-- How an alert tells the reader it fired, as TradingView's Notifications tab:
-- {popup?, push?, telegram?: bool, sound?: 'none' | a sound's id, soundSecs?}.
-- Empty is everything on with the default sound played once, as every alert
-- before this did.
ALTER TABLE alert ADD COLUMN notify JSONB NOT NULL DEFAULT '{}';
