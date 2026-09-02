-- Performance indexes for analytics and year/season yield filtering.
-- Run once on existing databases. New installs get these from schema.sql.

CREATE INDEX idx_yields_year_season ON yields (year, season, yield_kg);
CREATE INDEX idx_plots_region ON plots (region);
