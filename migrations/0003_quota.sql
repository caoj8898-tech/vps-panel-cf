-- D1 quota guard: indexed token lookup for agent reports (no full
-- servers scan per report) and indexed cleanup by timestamp.
ALTER TABLE servers ADD COLUMN token TEXT NOT NULL DEFAULT '';
UPDATE servers SET token = COALESCE(json_extract(data, '$.token'), '');
CREATE INDEX IF NOT EXISTS idx_servers_token ON servers (token);
CREATE INDEX IF NOT EXISTS idx_reports_ts ON reports (ts);
CREATE INDEX IF NOT EXISTS idx_pairing_first ON pairing (first_ts);
