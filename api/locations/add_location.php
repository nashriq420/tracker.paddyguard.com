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

if (!$input || !isset($input->location_name) || !isset($input->cooperation_id)) {
    die(json_encode(["error" => "Location name and cooperation required"]));
}

try {
    $stmt = $conn->prepare("INSERT INTO locations (location_name, cooperation_id) VALUES (?, ?)");
    $stmt->execute([$input->location_name, $input->cooperation_id]);

    echo json_encode([
        "success" => true,
        "location_id" => $conn->lastInsertId()
    ]);
} catch (PDOException $e) {
    if ($e->getCode() == 23000) {
        echo json_encode(["error" => "Location already exists in this cooperation"]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => $e->getMessage()]);
    }
}
?>