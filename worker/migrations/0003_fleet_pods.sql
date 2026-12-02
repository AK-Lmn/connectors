-- Computers the fleet-computers adapter started on fleet, so none is left running (ADR 0110, migration step 2).
-- Same columns as chat's pods table (chat schema.sql). The hourly cron (src/fleet-cleanup.js) calls pod_stop on each due row:
-- until is the time after which the computer is stopped, and a row leaves the table once fleet answers 200, 404 or 410.
CREATE TABLE IF NOT EXISTS fleet_pods (
  id TEXT PRIMARY KEY,          -- fleet pod id
  login TEXT NOT NULL,
  url TEXT,                     -- public link of the running app, when the task shared it
  created TEXT NOT NULL,
  until TEXT NOT NULL           -- the hourly cron stops the computer after this
);
CREATE INDEX IF NOT EXISTS fleet_pods_until ON fleet_pods (until);
CREATE INDEX IF NOT EXISTS fleet_pods_login ON fleet_pods (login, created);
