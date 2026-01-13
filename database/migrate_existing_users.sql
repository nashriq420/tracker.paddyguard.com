USE paddygua_tracker;

-- For existing region managers and farmers, we need to set their location_id
-- This is a one-time migration

-- Update IADA Barat Laut region managers
-- Set them to one of the locations under IADA Barat Laut
UPDATE users 
SET location_id = (
    SELECT l.id 
    FROM locations l
    JOIN cooperations c ON l.cooperation_id = c.id
    JOIN regions r ON c.region_id = r.id
    WHERE r.authority = 'IADA Barat Laut'
    LIMIT 1
)
WHERE role = 'region_manager' 
AND region = 'IADA Barat Laut'
AND location_id IS NULL;

-- Update MADA region managers
UPDATE users 
SET location_id = (
    SELECT l.id 
    FROM locations l
    JOIN cooperations c ON l.cooperation_id = c.id
    JOIN regions r ON c.region_id = r.id
    WHERE r.authority = 'MADA'
    LIMIT 1
)
WHERE role = 'region_manager' 
AND region = 'MADA'
AND location_id IS NULL;

-- Do the same for farmers if any exist
UPDATE users 
SET location_id = (
    SELECT l.id 
    FROM locations l
    JOIN cooperations c ON l.cooperation_id = c.id
    JOIN regions r ON c.region_id = r.id
    WHERE r.authority = users.region
    LIMIT 1
)
WHERE role = 'farmer' 
AND location_id IS NULL
AND region IS NOT NULL;