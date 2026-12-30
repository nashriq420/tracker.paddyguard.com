-- Performance indexes for analytics, dashboard stats, filtering, and pagination.
-- Run once on existing databases. New installs get the base indexes from schema.sql.

-- Base indexes (v1)
CREATE INDEX idx_yields_year_season ON yields (year, season, yield_kg);
CREATE INDEX idx_plots_region ON plots (region);

-- Additional indexes (v2)
CREATE INDEX idx_plots_location_id ON plots (location_id);
CREATE INDEX idx_users_role ON users (role);
CREATE INDEX idx_validation_alerts_year_status_plot ON validation_alerts (year, status, plot_id);
CREATE INDEX idx_photos_uploaded_at ON photos (uploaded_at);
CREATE INDEX idx_activity_logs_type_created ON activity_logs (activity_type, created_at);
CREATE INDEX idx_activity_logs_user_created ON activity_logs (user_id, created_at);
