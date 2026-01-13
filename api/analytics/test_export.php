<?php
require_once(__DIR__ . '/../../vendor/autoload.php');

// Test TCPDF
if (class_exists('TCPDF')) {
    echo "✅ TCPDF installed successfully<br>";
} else {
    echo "❌ TCPDF not found<br>";
}

// Test PhpSpreadsheet
if (class_exists('PhpOffice\PhpSpreadsheet\Spreadsheet')) {
    echo "✅ PhpSpreadsheet installed successfully<br>";
} else {
    echo "❌ PhpSpreadsheet not found<br>";
}

echo "<br>PHP Version: " . phpversion() . "<br>";
echo "Memory Limit: " . ini_get('memory_limit') . "<br>";
?>