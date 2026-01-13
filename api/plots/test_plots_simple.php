<?php
header('Content-Type: application/json');

$host = "localhost";
$db_name = "paddygua_tracker";
$username = "root";
$password = "";

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    
    // Simple query
    $stmt = $conn->query("SELECT * FROM plots");
    $plots = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    echo json_encode([
        "total_plots" => count($plots),
        "plots" => $plots,
        "columns" => array_keys($plots[0] ?? [])
    ]);
    
} catch(PDOException $e) {
    echo json_encode(["error" => $e->getMessage()]);
}
?>