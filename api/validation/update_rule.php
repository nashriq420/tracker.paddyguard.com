<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://localhost:8080');
header('Access-Control-Allow-Methods: POST, OPTIONS');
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

// Verify token
$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;
if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["error" => "No token provided"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);

if (!$decoded || !isset($decoded['user_id']) || $decoded['role'] !== 'admin') {
    http_response_code(403);
    die(json_encode(["error" => "Access denied. Admin only."]));
}

// Get input
$input = json_decode(file_get_contents("php://input"), true);

if (!isset($input['setting_key']) || !isset($input['setting_value'])) {
    http_response_code(400);
    die(json_encode(["error" => "setting_key and setting_value required"]));
}

$allowed_keys = [
    'min_yield',
    'max_yield',
    'max_increase_percent',
    'max_decrease_percent',
    'outlier_threshold',
    'auto_reject_errors'
];

if (!in_array($input['setting_key'], $allowed_keys)) {
    http_response_code(400);
    die(json_encode(["error" => "Invalid setting_key"]));
}

try {
    // Update or insert validation setting
    $stmt = $conn->prepare("
        INSERT INTO validation_settings (setting_key, setting_value, is_active)
        VALUES (?, ?, 1)
        ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = CURRENT_TIMESTAMP
    ");
    
    $stmt->execute([$input['setting_key'], $input['setting_value']]);
    
    echo json_encode([
        "success" => true,
        "message" => "Validation rule updated",
        "setting_key" => $input['setting_key'],
        "setting_value" => $input['setting_value']
    ]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>