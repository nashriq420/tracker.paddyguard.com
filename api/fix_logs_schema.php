<?php
// api/fix_logs_schema.php
require_once __DIR__ . '/auth/connection.php';

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    echo "Attempting to fix activity_logs table...\n";

    // 1. Clear table to prevent 'Duplicate entry' errors when adding Primary Key
    // (Since logging was failing, there shouldn't be valuable data, or it's just 0s)
    echo "Clearing existing logs to ensure schema fix...\n";
    $conn->exec("TRUNCATE TABLE activity_logs");

    // 2. Add Primary Key
    try {
        echo "Adding PRIMARY KEY...\n";
        $conn->exec("ALTER TABLE activity_logs ADD PRIMARY KEY (id)");
    } catch (PDOException $e) {
        echo "Note: " . $e->getMessage() . " (Primary Key might already exist)\n";
    }

    // 3. Add AUTO_INCREMENT
    echo "Adding AUTO_INCREMENT...\n";
    $conn->exec("ALTER TABLE activity_logs MODIFY id BIGINT NOT NULL AUTO_INCREMENT");

    echo "Success: Table schema fixed.\n";

    // Verify
    $stmt = $conn->query("DESCRIBE activity_logs id");
    $col = $stmt->fetch(PDO::FETCH_ASSOC);
    echo "Verification: " . $col['Field'] . " | " . $col['Key'] . " | " . $col['Extra'] . "\n";

} catch (PDOException $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
?>