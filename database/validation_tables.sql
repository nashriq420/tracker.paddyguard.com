-- Ensure foreign key checks are temporarily off
SET FOREIGN_KEY_CHECKS=0;

-- Validation Settings Table
CREATE TABLE IF NOT EXISTS validation_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    setting_key VARCHAR(50) NOT NULL UNIQUE,
    setting_value VARCHAR(255) NOT NULL,
    description TEXT,
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_setting_key (setting_key),
    INDEX idx_is_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert default validation rules
INSERT INTO validation_settings (setting_key, setting_value, description) VALUES
('min_yield', '2000', 'Minimum acceptable yield in kg'),
('max_yield', '12000', 'Maximum acceptable yield in kg'),
('max_increase_percent', '100', 'Maximum season-to-season increase percentage'),
('max_decrease_percent', '50', 'Maximum season-to-season decrease percentage'),
('outlier_threshold', '2.5', 'Standard deviations for outlier detection'),
('auto_reject_errors', '0', 'Automatically reject entries with errors (0=no, 1=yes)')
ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value);

-- Validation Alerts Table
CREATE TABLE IF NOT EXISTS validation_alerts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plot_id INT NOT NULL,
    year INT NOT NULL,
    season ENUM('1', '2') NOT NULL,
    yield_kg DECIMAL(10, 2) NOT NULL,
    alert_type ENUM('error', 'warning', 'info') NOT NULL,
    alert_data JSON,
    status ENUM('pending', 'resolved', 'flagged', 'ignored') DEFAULT 'pending',
    resolved_by INT NULL,
    resolved_at TIMESTAMP NULL,
    resolution_notes TEXT NULL,
    created_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_plot_year_season (plot_id, year, season),
    INDEX idx_status (status),
    INDEX idx_alert_type (alert_type),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Data Quality Log Table (for audit trail)
CREATE TABLE IF NOT EXISTS data_quality_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plot_id INT NOT NULL,
    year INT NOT NULL,
    season ENUM('1', '2') NOT NULL,
    old_value DECIMAL(10, 2) NULL,
    new_value DECIMAL(10, 2) NOT NULL,
    change_type ENUM('create', 'update', 'delete') NOT NULL,
    validation_status ENUM('valid', 'warning', 'error') NOT NULL,
    changed_by INT NULL,
    ip_address VARCHAR(45) NULL,
    user_agent TEXT NULL,
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE,
    FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_plot_id (plot_id),
    INDEX idx_changed_by (changed_by),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Regional Statistics Cache Table (for performance)
CREATE TABLE IF NOT EXISTS regional_quality_cache (
    id INT AUTO_INCREMENT PRIMARY KEY,
    region VARCHAR(100) NOT NULL,
    year INT NOT NULL,
    total_plots INT DEFAULT 0,
    plots_with_data INT DEFAULT 0,
    valid_entries INT DEFAULT 0,
    warnings INT DEFAULT 0,
    errors INT DEFAULT 0,
    avg_yield DECIMAL(10, 2) DEFAULT 0,
    completion_rate DECIMAL(5, 2) DEFAULT 0,
    quality_score DECIMAL(5, 2) DEFAULT 0,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_region_year (region, year),
    INDEX idx_year (year),
    INDEX idx_last_updated (last_updated)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Re-enable FK checks
SET FOREIGN_KEY_CHECKS=1;

-- Create views for easier querying

-- View: Current Year Validation Summary
CREATE OR REPLACE VIEW v_current_validation_summary AS
SELECT 
    p.id as plot_id,
    p.plot_lot,
    u.name as farmer_name,
    COALESCE(l.location_name, p.location) as location,
    COALESCE(r.region_name, p.region) as region,
    y.year,
    y.season,
    y.yield_kg,
    MAX(CASE WHEN va.rn = 1 THEN va.alert_type END) AS alert_type,
    MAX(CASE WHEN va.rn = 1 THEN va.status END) AS alert_status,
    COUNT(CASE WHEN JSON_EXTRACT(va.alert_data, '$.errors') IS NOT NULL THEN 1 END) as error_count,
    COUNT(CASE WHEN JSON_EXTRACT(va.alert_data, '$.warnings') IS NOT NULL THEN 1 END) as warning_count
FROM plots p
LEFT JOIN users u ON p.farmer_id = u.id
LEFT JOIN locations l ON p.location_id = l.id
LEFT JOIN cooperations c ON l.cooperation_id = c.id
LEFT JOIN regions r ON c.region_id = r.id
LEFT JOIN yields y ON p.id = y.plot_id
LEFT JOIN (
    SELECT plot_id, year, season, alert_type, status, alert_data,
           ROW_NUMBER() OVER (PARTITION BY plot_id, year, season ORDER BY created_at DESC, id DESC) AS rn
    FROM validation_alerts
    WHERE year = YEAR(CURDATE())
) va ON p.id = va.plot_id AND y.year = va.year AND y.season = va.season
WHERE y.year = YEAR(CURDATE())
GROUP BY p.id, y.year, y.season;

-- View: Pending Alerts Summary
CREATE OR REPLACE VIEW v_pending_alerts AS
SELECT 
    va.id,
    va.plot_id,
    p.plot_lot,
    u.name as farmer_name,
    COALESCE(l.location_name, p.location) as location,
    COALESCE(r.region_name, p.region) as region,
    va.year,
    va.season,
    va.yield_kg,
    va.alert_type,
    va.alert_data,
    va.created_at,
    DATEDIFF(NOW(), va.created_at) as days_pending
FROM validation_alerts va
JOIN plots p ON va.plot_id = p.id
JOIN users u ON p.farmer_id = u.id
LEFT JOIN locations l ON p.location_id = l.id
LEFT JOIN cooperations c ON l.cooperation_id = c.id
LEFT JOIN regions r ON c.region_id = r.id
WHERE va.status = 'pending'
ORDER BY 
    CASE va.alert_type 
        WHEN 'error' THEN 1 
        WHEN 'warning' THEN 2 
        ELSE 3 
    END,
    va.created_at DESC;

-- Stored Procedure: Update Regional Quality Cache
DELIMITER //

CREATE PROCEDURE update_regional_quality_cache(IN target_year INT)
BEGIN
    DELETE FROM regional_quality_cache WHERE year = target_year;
    
    INSERT INTO regional_quality_cache (
        region, 
        year, 
        total_plots, 
        plots_with_data, 
        valid_entries, 
        warnings, 
        errors, 
        avg_yield, 
        completion_rate, 
        quality_score
    )
    SELECT 
        COALESCE(r.authority, p.region) as region,
        target_year as year,
        COUNT(DISTINCT p.id) as total_plots,
        COUNT(DISTINCT CASE WHEN y.id IS NOT NULL THEN p.id END) as plots_with_data,
        COUNT(DISTINCT CASE WHEN va.id IS NULL AND y.id IS NOT NULL THEN y.plot_id END) as valid_entries,
        COUNT(DISTINCT CASE WHEN va.alert_type = 'warning' THEN va.id END) as warnings,
        COUNT(DISTINCT CASE WHEN va.alert_type = 'error' THEN va.id END) as errors,
        AVG(y.yield_kg) as avg_yield,
        (COUNT(DISTINCT CASE WHEN y.id IS NOT NULL THEN p.id END) * 100.0 / COUNT(DISTINCT p.id)) as completion_rate,
        CASE 
            WHEN COUNT(DISTINCT CASE WHEN y.id IS NOT NULL THEN p.id END) > 0 
            THEN (COUNT(DISTINCT CASE WHEN va.id IS NULL AND y.id IS NOT NULL THEN y.plot_id END) * 100.0 / COUNT(DISTINCT CASE WHEN y.id IS NOT NULL THEN p.id END))
            ELSE 100
        END as quality_score
    FROM plots p
    LEFT JOIN yields y ON p.id = y.plot_id AND y.year = target_year
    LEFT JOIN validation_alerts va ON p.id = va.plot_id AND va.year = target_year AND va.status = 'pending'
    LEFT JOIN locations l ON p.location_id = l.id
    LEFT JOIN cooperations c ON l.cooperation_id = c.id
    LEFT JOIN regions r ON c.region_id = r.id
    GROUP BY COALESCE(r.authority, p.region)
    HAVING region IS NOT NULL;
END //

DELIMITER ;

-- Create triggers to automatically log data changes
DELIMITER //

CREATE TRIGGER after_yield_insert
AFTER INSERT ON yields
FOR EACH ROW
BEGIN
    INSERT INTO data_quality_log (
        plot_id, 
        year, 
        season, 
        old_value, 
        new_value, 
        change_type, 
        validation_status, 
        changed_by
    )
    VALUES (
        NEW.plot_id,
        NEW.year,
        NEW.season,
        NULL,
        NEW.yield_kg,
        'create',
        'valid',
        @current_user_id
    );
END //

CREATE TRIGGER after_yield_update
AFTER UPDATE ON yields
FOR EACH ROW
BEGIN
    INSERT INTO data_quality_log (
        plot_id, 
        year, 
        season, 
        old_value, 
        new_value, 
        change_type, 
        validation_status, 
        changed_by
    )
    VALUES (
        NEW.plot_id,
        NEW.year,
        NEW.season,
        OLD.yield_kg,
        NEW.yield_kg,
        'update',
        'valid',
        @current_user_id
    );
END //

DELIMITER ;

-- Initial cache population for current year
CALL update_regional_quality_cache(YEAR(CURDATE()));
