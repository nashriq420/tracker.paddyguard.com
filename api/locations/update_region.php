<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

// Connection is already established in connection.php
require_once '../auth/connection.php';
if (!isset($conn)) {
    die(json_encode(["error" => "Database connection failed"]));
}

require_once(__DIR__ . '/../config/database.php');

// Verify token using centralized function
$decoded = verifyToken();
$token = str_replace('Bearer ', '', $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');

if (!$decoded || !isset($decoded['user_id']) || $decoded['role'] !== 'admin') {
    http_response_code(403);
    die(json_encode(["error" => "Access denied"]));
}

$input = json_decode(file_get_contents("php://input"));

if (!$input || !isset($input->id) || !isset($input->region_code) || !isset($input->region_name) || !isset($input->authority) || !isset($input->state_id)) {
    die(json_encode(["error" => "All fields required"]));
}

try {
    $stmt = $conn->prepare("UPDATE regions SET region_code = ?, region_name = ?, authority = ?, state_id = ? WHERE id = ?");
    $stmt->execute([strtoupper($input->region_code), $input->region_name, $input->authority, $input->state_id, $input->id]);

    echo json_encode(["success" => true, "message" => "Region updated"]);
} catch (PDOException $e) {
    if ($e->getCode() == 23000) {
        echo json_encode(["error" => "Region already exists"]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => $e->getMessage()]);
    }
}
?>