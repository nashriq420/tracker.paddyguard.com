-- Use existing database
USE paddygua_tracker;

-- Create state
CREATE TABLE states (
    id INT AUTO_INCREMENT PRIMARY KEY,
    state_code VARCHAR(10) NOT NULL,
    state_name VARCHAR(100) NOT NULL,

    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_state_code (state_code),
    UNIQUE KEY uq_state_name (state_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- REGIONS (with Authority)
CREATE TABLE regions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    region_code VARCHAR(10) NOT NULL,
    region_name VARCHAR(100) NOT NULL,
    authority VARCHAR(100) NOT NULL,

    state_id INT NOT NULL,

    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_region_code (region_code),
    UNIQUE KEY uq_state_region (state_id, region_name),

    CONSTRAINT fk_regions_state
        FOREIGN KEY (state_id)
        REFERENCES states(id)
        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- COOPERATIONS (PPK)
CREATE TABLE cooperations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cooperation_code VARCHAR(15) NOT NULL,
    cooperation_name VARCHAR(100) NOT NULL,

    region_id INT NOT NULL,

    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_cooperation_code (cooperation_code),
    UNIQUE KEY uq_region_cooperation (region_id, cooperation_name),

    CONSTRAINT fk_cooperations_region
        FOREIGN KEY (region_id)
        REFERENCES regions(id)
        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- LOCATIONS (Lowest Level)
CREATE TABLE locations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    location_name VARCHAR(100) NOT NULL,

    cooperation_id INT NOT NULL,

    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_cooperation_location (cooperation_id, location_name),

    CONSTRAINT fk_locations_cooperation
        FOREIGN KEY (cooperation_id)
        REFERENCES cooperations(id)
        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;