<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://localhost:8080');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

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

$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;

if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["error" => "No token provided"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);

if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["error" => "Invalid token"]));
}

$role = $decoded['role'];

if ($role !== 'admin' && $role !== 'region_manager') {
    http_response_code(403);
    die(json_encode(["error" => "Access denied"]));
}

try {
    // Check if users table has location_id column
    $checkColumn = $conn->query("SHOW COLUMNS FROM users LIKE 'location_id'");
    $hasLocationId = $checkColumn->rowCount() > 0;
    
    if ($hasLocationId) {
        $query = "SELECT u.id, u.name, u.phone, u.role, u.created_at,
                  COALESCE(u.region, r.region_name) as region,
                  COALESCE(u.location, l.location_name) as location,
                  u.location_id,
                  l.location_name as full_location,
                  c.cooperation_name,
                  r.region_name as full_region,
                  r.authority
                  FROM users u
                  LEFT JOIN locations l ON u.location_id = l.id
                  LEFT JOIN cooperations c ON l.cooperation_id = c.id
                  LEFT JOIN regions r ON c.region_id = r.id
                  WHERE 1=1";
    } else {
        $query = "SELECT id, name, phone, role, region, location, created_at 
                  FROM users WHERE 1=1";
    }
    
    if ($role === 'region_manager') {
        // Get region manager's authority/region
        $regionQuery = "SELECT region FROM users WHERE id = ?";
        $regionStmt = $conn->prepare($regionQuery);
        $regionStmt->execute([$decoded['user_id']]);
        $regionData = $regionStmt->fetch(PDO::FETCH_ASSOC);
        
        if ($hasLocationId) {
            $query .= " AND (r.authority = ? OR u.region = ? OR u.id = ?)";
            $stmt = $conn->prepare($query . " ORDER BY u.created_at DESC");
            $stmt->execute([$regionData['region'], $regionData['region'], $decoded['user_id']]);
        } else {
            $query .= " AND (region = ? OR id = ?)";
            $stmt = $conn->prepare($query . " ORDER BY created_at DESC");
            $stmt->execute([$regionData['region'], $decoded['user_id']]);
        }
    } else {
        // Admin sees all
        $stmt = $conn->prepare($query . " ORDER BY u.created_at DESC");
        $stmt->execute();
    }
    
    $users = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    echo json_encode(["success" => true, "users" => $users]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>