<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://localhost:8080');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

$host = "localhost";
$db_name = "paddygua_tracker";
$username = "root";
$password = "";

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch(PDOException $e) {
    die(json_encode(["error" => "Connection failed"]));
}

try {
    $state_id = $_GET['state_id'] ?? null;
    $region_id = $_GET['region_id'] ?? null;
    $cooperation_id = $_GET['cooperation_id'] ?? null;
    
    $response = ["success" => true];
    
    // Get States
    $stmt = $conn->query("SELECT * FROM states WHERE is_active = 1 ORDER BY state_name");
    $response['states'] = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Get Regions (filtered by state if provided)
    $query = "SELECT r.*, s.state_name 
              FROM regions r 
              JOIN states s ON r.state_id = s.id 
              WHERE r.is_active = 1";
    if ($state_id) {
        $query .= " AND r.state_id = ?";
        $stmt = $conn->prepare($query . " ORDER BY r.region_name");
        $stmt->execute([$state_id]);
    } else {
        $stmt = $conn->query($query . " ORDER BY r.region_name");
    }
    $response['regions'] = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Get Cooperations (filtered by region if provided)
    $query = "SELECT c.*, r.region_name, r.authority 
              FROM cooperations c 
              JOIN regions r ON c.region_id = r.id 
              WHERE c.is_active = 1";
    if ($region_id) {
        $query .= " AND c.region_id = ?";
        $stmt = $conn->prepare($query . " ORDER BY c.cooperation_name");
        $stmt->execute([$region_id]);
    } else {
        $stmt = $conn->query($query . " ORDER BY c.cooperation_name");
    }
    $response['cooperations'] = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Get Locations
    // We join locations -> cooperations -> regions
    $query = "SELECT l.id, l.location_name, l.cooperation_id, c.cooperation_name, r.region_name 
              FROM locations l 
              JOIN cooperations c ON l.cooperation_id = c.id 
              JOIN regions r ON c.region_id = r.id 
              WHERE l.is_active = 1";
    
    if ($cooperation_id) {
        $query .= " AND l.cooperation_id = ?";
        $stmt = $conn->prepare($query . " ORDER BY l.location_name");
        $stmt->execute([$cooperation_id]);
    } else {
        $stmt = $conn->query($query . " ORDER BY l.location_name");
    }
    $response['locations'] = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    echo json_encode($response);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => $e->getMessage()]);
}
?>