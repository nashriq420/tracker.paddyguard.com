<?php
ini_set('display_errors', 1);
error_reporting(E_ALL);

echo "Step 1: Start\n";

try {
    require_once __DIR__ . '/connection.php';
    echo "Step 2: Connection included\n";

    if (isset($conn))
        echo "Conn set\n";
    else
        echo "Conn NOT set\n";

    echo "Step 3: Including log_activity.php\n";
    require_once __DIR__ . '/../logs/log_activity.php';
    echo "Step 4: log_activity included\n";

    // Test the logActivity function
    // We need to mock some data if we want to call it, but let's just see if compilation works
    if (function_exists('logActivity')) {
        echo "Step 5: logActivity function exists\n";
    }

} catch (Throwable $e) {
    echo "Caught Error: " . $e->getMessage() . " in " . $e->getFile() . ":" . $e->getLine() . "\n";
}

echo "Step 6: End\n";
?>
