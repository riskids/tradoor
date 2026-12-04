-- TradingView's two alert settings beyond the level itself. `every_time`: the
-- alert stays active after it fires and fires again, at most once a minute
-- ("Every time" against "Only once"). `expires_at`: unix ms past which it
-- stops by itself; NULL is open-ended.
ALTER TABLE alert ADD COLUMN every_time BOOLEAN NOT NULL DEFAULT FALSE, ADD COLUMN expires_at BIGINT;
