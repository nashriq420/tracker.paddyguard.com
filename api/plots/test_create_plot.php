<?php
header('Content-Type: application/json');

$host = "localhost";
$db_name = "paddygua_tracker";
$username = "root";
$password = "";

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    
    // Test data
    $stmt = $conn->prepare("INSERT INTO plots (plot_lot, farmer_id, region, location) 
                           VALUES (?, ?, ?, ?)");
    
    $result = $stmt->execute(['TEST-001', 2, 'MADA', 'Wilayah I']);
    
    if ($result) {
        echo json_encode(["success" => true, "plot_id" => $conn->lastInsertId()]);
    }
    
} catch(PDOException $e) {
    echo json_encode(["error" => $e->getMessage()]);
}
?>