<?php
// api/migrations/fix_activity_logs_schema.php
require_once __DIR__ . '/../auth/connection.php';

try {
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    // Check columns
    $stmt = $conn->query("SHOW COLUMNS FROM activity_logs LIKE 'activity_description'");
    $hasNewCol = $stmt->fetch();

    $stmt = $conn->query("SHOW COLUMNS FROM activity_logs LIKE 'description'");
    $hasOldCol = $stmt->fetch();

    if (!$hasNewCol && $hasOldCol) {
        echo "Renaming 'description' to 'activity_description'...\n";
        $conn->exec("ALTER TABLE activity_logs CHANGE COLUMN description activity_description TEXT");
        echo "Done.\n";
    } elseif (!$hasNewCol && !$hasOldCol) {
        echo "Adding 'activity_description' column...\n";
        $conn->exec("ALTER TABLE activity_logs ADD COLUMN activity_description TEXT");
        echo "Done.\n";
    } else {
        echo "Column 'activity_description' already exists.\n";
    }

    // Also check if 'activity_type' exists (it should, but just in case)
    $stmt = $conn->query("SHOW COLUMNS FROM activity_logs LIKE 'activity_type'");
    if (!$stmt->fetch()) {
        echo "Adding 'activity_type' column...\n";
        $conn->exec("ALTER TABLE activity_logs ADD COLUMN activity_type VARCHAR(100) NOT NULL DEFAULT 'UNKNOWN'");
        echo "Done.\n";
    }

} catch (PDOException $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
?>