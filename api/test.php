<?php
// Test database connection
require_once __DIR__ . '/auth/connection.php';

try {
    if (!isset($conn) || !($conn instanceof PDO)) {
        throw new RuntimeException('Database connection is not available');
    }

    echo "Database connected successfully!<br>";

    // Check if users table exists
    $stmt = $conn->query("SHOW TABLES");
    $tables = $stmt->fetchAll(PDO::FETCH_COLUMN);
    echo "Tables found: " . implode(", ", $tables);

} catch (Throwable $e) {
    echo "Connection failed: " . $e->getMessage();
}
?>
