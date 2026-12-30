-- Trial Management Schema for Paddy Guard
-- Supports Admin and respective PPK (Region Manager / Cooperation) management
-- Includes 5 scheduled sprays per season (+ optional 6th spray), per-spray photo galleries,
-- full season gallery aggregation, and per-season total yield.

USE paddygua_tracker;

-- Trials table
CREATE TABLE IF NOT EXISTS trials (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plot_number VARCHAR(100) NULL,
    trial_name VARCHAR(255) NOT NULL,
    location_id INT NULL,
    cooperation_id INT NULL,
    region_id INT NULL,
    region_name VARCHAR(150) NULL,
    ppk_name VARCHAR(150) NULL,
    location_text VARCHAR(255) NULL,
    person_in_charge VARCHAR(255) NULL,
    pic_phone VARCHAR(30) NULL,
    start_date DATE NULL,
    variety VARCHAR(100) NULL,
    area_ha DECIMAL(10, 4) NULL,
    treatment_notes TEXT NULL,
    status ENUM('planned', 'active', 'completed', 'archived') NOT NULL DEFAULT 'active',
    created_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_trials_plot_number (plot_number),
    INDEX idx_trials_cooperation (cooperation_id),
    INDEX idx_trials_region (region_id),
    INDEX idx_trials_status (status),
    CONSTRAINT fk_trials_location FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL,
    CONSTRAINT fk_trials_cooperation FOREIGN KEY (cooperation_id) REFERENCES cooperations(id) ON DELETE SET NULL,
    CONSTRAINT fk_trials_region FOREIGN KEY (region_id) REFERENCES regions(id) ON DELETE SET NULL,
    CONSTRAINT fk_trials_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Trial plots & participants (multiple plots per trial, each with optional owner/participant & phone)
CREATE TABLE IF NOT EXISTS trial_plots (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trial_id INT NOT NULL,
    plot_number VARCHAR(100) NULL,
    owner_name VARCHAR(255) NULL,
    owner_phone VARCHAR(30) NULL,
    area_ha DECIMAL(10, 4) NULL,
    notes VARCHAR(500) NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_trial_plots_trial (trial_id),
    CONSTRAINT fk_trial_plots_trial FOREIGN KEY (trial_id) REFERENCES trials(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Trial seasons table (each season has a total yield and 5 scheduled sprays + optional 6th)
CREATE TABLE IF NOT EXISTS trial_seasons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trial_id INT NOT NULL,
    year INT NOT NULL,
    season ENUM('1', '2') NOT NULL,
    season_start_date DATE NULL,
    harvest_date DATE NULL,
    total_yield_kg DECIMAL(12, 2) NULL,
    yield_per_ha_kg DECIMAL(12, 2) NULL,
    control_yield_kg DECIMAL(12, 2) NULL,
    status ENUM('pending', 'ongoing', 'completed') NOT NULL DEFAULT 'ongoing',
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_trial_year_season (trial_id, year, season),
    INDEX idx_trial_seasons_year (year, season),
    CONSTRAINT fk_trial_seasons_trial FOREIGN KEY (trial_id) REFERENCES trials(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Trial scheduled sprays (5 scheduled sprays + optional 6th per season: spray_number 1..6)
CREATE TABLE IF NOT EXISTS trial_sprays (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trial_season_id INT NOT NULL,
    spray_number TINYINT NOT NULL,
    scheduled_date DATE NULL,
    actual_date DATE NULL,
    days_after_sowing INT NULL,
    product_used VARCHAR(255) NULL,
    dosage VARCHAR(100) NULL,
    weather_condition VARCHAR(100) NULL,
    status ENUM('pending', 'completed', 'missed', 'rescheduled') NOT NULL DEFAULT 'pending',
    remarks TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_season_spray (trial_season_id, spray_number),
    CONSTRAINT fk_trial_sprays_season FOREIGN KEY (trial_season_id) REFERENCES trial_seasons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Trial spray photos (gallery per spray & aggregated full gallery per season)
CREATE TABLE IF NOT EXISTS trial_spray_photos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trial_id INT NOT NULL,
    trial_season_id INT NOT NULL,
    trial_spray_id INT NOT NULL,
    spray_number TINYINT NOT NULL,
    uploaded_by INT NULL,
    filename VARCHAR(255) NOT NULL,
    filepath VARCHAR(500) NOT NULL,
    caption VARCHAR(500) NULL,
    taken_at DATE NULL,
    latitude DECIMAL(10, 8) NULL,
    longitude DECIMAL(11, 8) NULL,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_trial_photos_trial (trial_id),
    INDEX idx_trial_photos_season (trial_season_id),
    INDEX idx_trial_photos_spray (trial_spray_id, spray_number),
    CONSTRAINT fk_trial_photos_trial FOREIGN KEY (trial_id) REFERENCES trials(id) ON DELETE CASCADE,
    CONSTRAINT fk_trial_photos_season FOREIGN KEY (trial_season_id) REFERENCES trial_seasons(id) ON DELETE CASCADE,
    CONSTRAINT fk_trial_photos_spray FOREIGN KEY (trial_spray_id) REFERENCES trial_sprays(id) ON DELETE CASCADE,
    CONSTRAINT fk_trial_photos_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
