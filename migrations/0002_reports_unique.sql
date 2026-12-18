-- reports (SLA source) dedup: one row per server per second, so backup
-- import can INSERT OR IGNORE and chunked re-import stays idempotent.
DELETE FROM reports WHERE rowid NOT IN (SELECT MIN(rowid) FROM reports GROUP BY server_id, ts);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_unique ON reports (server_id, ts);
