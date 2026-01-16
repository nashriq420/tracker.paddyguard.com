<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: https://tracker.paddyguard.com');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once '../auth/connection.php';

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

try {
    $query = "SELECT u.id, u.name, u.phone, u.role, u.location_id,
              CONCAT_WS(' - ', s.state_name, r.region_name, c.cooperation_name, l.location_name) as full_location,
              l.location_name,
              c.cooperation_name,
              r.region_name,
              r.authority,
              s.state_name
              FROM users u
              LEFT JOIN locations l ON u.location_id = l.id
              LEFT JOIN cooperations c ON l.cooperation_id = c.id
              LEFT JOIN regions r ON c.region_id = r.id
              LEFT JOIN states s ON r.state_id = s.id
              WHERE u.id = ?";
    
    $stmt = $conn->prepare($query);
    $stmt->execute([$user_id]);
    
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    
    if ($user) {
        echo json_encode([
            "success" => true,
            "user" => $user
        ]);
    } else {
        http_response_code(404);
        echo json_encode(["error" => "User not found"]);
    }
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>