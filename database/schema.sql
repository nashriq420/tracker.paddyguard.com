
CREATE DATABASE IF NOT EXISTS paddygua_tracker CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE paddygua_tracker;

-- Users table (Admin, Region Managers, Farmers)
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(20) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin', 'region_manager', 'farmer') NOT NULL,
    region VARCHAR(100),
    location VARCHAR(100),
    location_id INT NULL,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Plots table
CREATE TABLE plots (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plot_lot VARCHAR(100) NOT NULL UNIQUE,
    farmer_id INT NOT NULL,
    location_id INT NULL,
    region VARCHAR(100) NOT NULL,
    location VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_plots_region (region)
);

-- Yields table
CREATE TABLE yields (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plot_id INT NOT NULL,
    year INT NOT NULL,
    season ENUM('1', '2') NOT NULL,
    yield_kg DECIMAL(10, 2) NOT NULL,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE,
    UNIQUE KEY unique_plot_year_season (plot_id, year, season),
    INDEX idx_yields_year_season (year, season, yield_kg)
);

-- Photos table
CREATE TABLE photos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plot_id INT NOT NULL,
    farmer_id INT NOT NULL,
    filename VARCHAR(255) NOT NULL,
    filepath VARCHAR(500) NOT NULL,
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE,
    FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Insert default admin user (password: admin123)
INSERT INTO users (name, phone, password, role) 
VALUES ('Admin', '0123456789', '$2y$10$hDA23c.7fUmiiZlyuv/2QOxnnWrau9jx5cRzUuq63/y81qcV/TMwm', 'admin');
