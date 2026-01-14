-- Add activity_logs table to schema.sql

CREATE TABLE activity_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    user_name VARCHAR(255),
    user_role ENUM('admin', 'region_manager', 'farmer') NOT NULL,
    activity_type ENUM(
        'login', 
        'logout', 
        'create_user', 
        'update_user', 
        'delete_user',
        'create_plot', 
        'update_plot', 
        'delete_plot',
        'update_yield',
        'upload_photo',
        'delete_photo',
        'create_location',
        'update_location',
        'delete_location',
        'view_dashboard',
        'export_data',
        'bulk_import'
    ) NOT NULL,
    activity_description TEXT,
    entity_type VARCHAR(50),
    entity_id INT,
    entity_name VARCHAR(255),
    old_value TEXT,
    new_value TEXT,
    ip_address VARCHAR(45),
    user_agent TEXT,
    location_id INT,
    region_name VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_id (user_id),
    INDEX idx_activity_type (activity_type),
    INDEX idx_created_at (created_at),
    INDEX idx_region (region_name),
    INDEX idx_location (location_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add index for faster queries
CREATE INDEX idx_user_activity ON activity_logs(user_id, activity_type, created_at);
CREATE INDEX idx_region_activity ON activity_logs(region_name, created_at);