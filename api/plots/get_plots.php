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

$user_id = $decoded['user_id'];
$role = $decoded['role'];

try {
    $query = "SELECT p.*, u.name as farmer_name, u.phone as farmer_phone,
              COALESCE(l.location_name, p.location) as location_name,
              COALESCE(c.cooperation_name, '') as cooperation_name,
              COALESCE(r.region_name, p.region) as region_name,
              COALESCE(r.authority, p.region) as authority,
              COALESCE(s.state_name, '') as state_name,
              y1.yield_kg as season1_2024, y2.yield_kg as season2_2024,
              y3.yield_kg as season1_2025, y4.yield_kg as season2_2025,
              y5.yield_kg as season1_2026, y6.yield_kg as season2_2026
              FROM plots p
              LEFT JOIN users u ON p.farmer_id = u.id
              LEFT JOIN locations l ON p.location_id = l.id
              LEFT JOIN cooperations c ON l.cooperation_id = c.id
              LEFT JOIN regions r ON c.region_id = r.id
              LEFT JOIN states s ON r.state_id = s.id
              LEFT JOIN yields y1 ON p.id = y1.plot_id AND y1.year = 2024 AND y1.season = '1'
              LEFT JOIN yields y2 ON p.id = y2.plot_id AND y2.year = 2024 AND y2.season = '2'
              LEFT JOIN yields y3 ON p.id = y3.plot_id AND y3.year = 2025 AND y3.season = '1'
              LEFT JOIN yields y4 ON p.id = y4.plot_id AND y4.year = 2025 AND y4.season = '2'
              LEFT JOIN yields y5 ON p.id = y5.plot_id AND y5.year = 2026 AND y5.season = '1'
              LEFT JOIN yields y6 ON p.id = y6.plot_id AND y6.year = 2026 AND y6.season = '2'";
    
    if ($role === 'region_manager') {
        $userQuery = "SELECT region FROM users WHERE id = ?";
        $userStmt = $conn->prepare($userQuery);
        $userStmt->execute([$user_id]);
        $userData = $userStmt->fetch(PDO::FETCH_ASSOC);
        
        $query .= " WHERE (r.authority = ? OR p.region = ?)";
        $stmt = $conn->prepare($query);
        $stmt->execute([$userData['region'], $userData['region']]);
    } elseif ($role === 'farmer') {
        $query .= " WHERE p.farmer_id = ?";
        $stmt = $conn->prepare($query);
        $stmt->execute([$user_id]);
    } else {
        $stmt = $conn->prepare($query);
        $stmt->execute();
    }
    
    $plots = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Add legacy fields for compatibility
    foreach ($plots as &$plot) {
        if (!isset($plot['region']) || empty($plot['region'])) {
            $plot['region'] = $plot['region_name'];
        }
        if (!isset($plot['location']) || empty($plot['location'])) {
            $plot['location'] = $plot['location_name'];
        }
    }
    
    echo json_encode(["success" => true, "plots" => $plots]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>