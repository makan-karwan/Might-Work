-- Issue #67: open trip pages check every 5 seconds for log entries newer than the last one they
-- saw ("where trip_id = ? and id > ?"). This index answers that without reading the trip's log.
create index change_log_trip_id_idx on public.change_log (trip_id, id);
