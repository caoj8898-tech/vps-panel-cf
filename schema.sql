-- vps-panel-cf D1 schema (phase 1)
-- servers.data is a JSON blob with the same field names as old panel config.json
-- server entries (id/name/token/flag/country/tags/quota_gb/reset_day/net_mode/
-- expire_date/period_tz/show_alive/created/created_manual/used_offset/
-- used_offset_period/vnstat_*/throttle/cutoff/throttle_cleared_until/os/arch/
-- virt/last_ip). sort preserves dashboard order (fixed chart colors by order).
CREATE TABLE IF NOT EXISTS settings (
  k TEXT PRIMARY KEY,
  v TEXT
);
CREATE TABLE IF NOT EXISTS servers (
  id TEXT PRIMARY KEY,
  sort INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL,
  token TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_servers_token ON servers (token);
CREATE TABLE IF NOT EXISTS state (
  server_id TEXT PRIMARY KEY,
  last_ts INTEGER NOT NULL DEFAULT 0,
  last_rx INTEGER NOT NULL DEFAULT 0,
  last_tx INTEGER NOT NULL DEFAULT 0,
  rx_speed REAL NOT NULL DEFAULT 0,
  tx_speed REAL NOT NULL DEFAULT 0,
  spark TEXT NOT NULL DEFAULT '[]',
  payload TEXT NOT NULL DEFAULT '{}',
  hist_min INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS monthly (
  server_id TEXT NOT NULL,
  period TEXT NOT NULL,
  rx_bytes INTEGER NOT NULL DEFAULT 0,
  tx_bytes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (server_id, period)
);
CREATE TABLE IF NOT EXISTS history (
  server_id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  cpu_pct REAL,
  mem_pct REAL,
  disk_pct REAL,
  rx_speed REAL,
  tx_speed REAL,
  ping1 REAL,
  ping2 REAL,
  ping3 REAL,
  loss1 REAL,
  loss2 REAL,
  loss3 REAL,
  PRIMARY KEY (server_id, ts)
);
CREATE INDEX IF NOT EXISTS idx_history_ts ON history (ts);
CREATE TABLE IF NOT EXISTS reports (
  server_id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  rx_total INTEGER NOT NULL DEFAULT 0,
  tx_total INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_reports ON reports (server_id, ts);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_unique ON reports (server_id, ts);
CREATE TABLE IF NOT EXISTS pairing (
  agent_id TEXT PRIMARY KEY,
  hostname TEXT,
  ip TEXT,
  first_ts INTEGER,
  last_ts INTEGER
);
CREATE TABLE IF NOT EXISTS bindings (
  agent_id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_fails (
  ip TEXT PRIMARY KEY,
  fails TEXT NOT NULL DEFAULT '[]',
  locked_until INTEGER NOT NULL DEFAULT 0,
  alerted_ts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pair_hits (
  ip TEXT PRIMARY KEY,
  hits TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS sent_alerts (
  key TEXT PRIMARY KEY,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  server_id TEXT,
  kind TEXT,
  text TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events (ts);
CREATE INDEX IF NOT EXISTS idx_pairing_first ON pairing (first_ts);
