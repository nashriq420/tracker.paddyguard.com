<?php
header('Content-Type: application/json');

$host = "localhost";
$db_name = "paddygua_tracker";
$username = "root";
$password = "";

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    
    // Test insert
    $stmt = $conn->prepare("INSERT INTO yields (plot_id, year, season, yield_kg) 
                           VALUES (?, ?, ?, ?)
                           ON DUPLICATE KEY UPDATE yield_kg = ?");
    
    $result = $stmt->execute([1, 2025, '1', 5000, 5000]);
    
    if ($result) {
        echo json_encode(["success" => true, "message" => "Test yield created"]);
    }
    
} catch(PDOException $e) {
    echo json_encode(["error" => $e->getMessage()]);
}
?>