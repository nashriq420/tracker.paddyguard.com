<?php
header('Content-Type: application/json');

// Database connection
$host = "localhost";
$db_name = "paddygua_tracker";
$username = "root";
$password = "";

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    
    // Test insert
    $stmt = $conn->prepare("INSERT INTO users (name, phone, password, role, region, location, created_by) 
                           VALUES (?, ?, ?, ?, ?, ?, ?)");
    
    $test_password = password_hash("test123", PASSWORD_BCRYPT);
    
    $result = $stmt->execute([
        'Test User',
        '0999999999',
        $test_password,
        'farmer',
        'MADA',
        'Wilayah I',
        1
    ]);
    
    if ($result) {
        echo json_encode(["success" => true, "message" => "Test user created"]);
    } else {
        echo json_encode(["error" => "Insert failed"]);
    }
    
} catch(PDOException $e) {
    echo json_encode(["error" => $e->getMessage()]);
}
?>