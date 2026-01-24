<?php
error_reporting(E_ALL);
ini_set('display_errors', 1);

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once '../auth/connection.php';

// Verify token
$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;

if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["success" => false, "error" => "No token provided"]));
}

$token = $matches[1];
// FIX: Hybrid Decoding
if (strpos($token, '.') !== false) {
    $parts = explode('.', $token);
    $decoded = json_decode(base64_decode(str_replace(['-', '_'], ['+', '/'], $parts[1])), true);
} else {
    $decoded = json_decode(base64_decode($token), true);
}

if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["success" => false, "error" => "Invalid token"]));
}

$user_id = $decoded['user_id'];
$role = $decoded['role'];

try {
    // First check if table exists
    $tableCheck = $conn->query("SHOW TABLES LIKE 'plant_health_analyses'");
    if ($tableCheck->rowCount() === 0) {
        die(json_encode([
            "success" => false, 
            "error" => "Table plant_health_analyses does not exist. Please run the schema SQL first.",
            "analyses" => []
        ]));
    }
    
    $query = "SELECT 
              pha.id,
              pha.plot_id,
              pha.farmer_id,
              pha.image_path,
              pha.health_status,
              pha.analysis_result,
              pha.urgency_level,
              pha.analyzed_at,
              p.plot_lot,
              u.name as farmer_name,
              u.phone as farmer_phone,
              COALESCE(l.location_name, p.location, 'Unknown') as location,
              COALESCE(r.region_name, p.region, 'Unknown') as region
              FROM plant_health_analyses pha
              LEFT JOIN plots p ON pha.plot_id = p.id
              LEFT JOIN users u ON pha.farmer_id = u.id
              LEFT JOIN locations l ON p.location_id = l.id
              LEFT JOIN cooperations c ON l.cooperation_id = c.id
              LEFT JOIN regions r ON c.region_id = r.id";
    
    // Filter based on role
    if ($role === 'farmer') {
        $query .= " WHERE pha.farmer_id = ?";
        $stmt = $conn->prepare($query . " ORDER BY pha.analyzed_at DESC");
        $stmt->execute([$user_id]);
    } elseif ($role === 'region_manager') {
        $userQuery = "SELECT region FROM users WHERE id = ?";
        $userStmt = $conn->prepare($userQuery);
        $userStmt->execute([$user_id]);
        $userData = $userStmt->fetch(PDO::FETCH_ASSOC);
        
        $query .= " WHERE (r.authority = ? OR p.region = ?)";
        $stmt = $conn->prepare($query . " ORDER BY pha.analyzed_at DESC");
        $stmt->execute([$userData['region'], $userData['region']]);
    } else {
        // Admin sees all
        $stmt = $conn->prepare($query . " ORDER BY pha.analyzed_at DESC");
        $stmt->execute();
    }
    
    $analyses = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    echo json_encode([
        "success" => true, 
        "analyses" => $analyses,
        "count" => count($analyses),
        "role" => $role
    ]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "error" => "Database error: " . $e->getMessage(),
        "analyses" => []
    ]);
}
?>