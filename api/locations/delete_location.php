<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: DELETE, OPTIONS');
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

if (
    !$decoded ||
    !isset($decoded['user_id']) ||
    !isset($decoded['role']) ||
    $decoded['role'] !== 'admin'
) {
    http_response_code(403);
    echo json_encode(["error" => "Access denied"]);
    exit;
}

/* ---------- INPUT ---------- */

$data = json_decode(file_get_contents("php://input"), true);

if (!$data || empty($data['id'])) {
    http_response_code(400);
    echo json_encode(["error" => "Location ID is required"]);
    exit;
}

try {
    $stmt = $conn->prepare("
        UPDATE locations
        SET is_active = 0
        WHERE id = ?
    ");

    $stmt->execute([$data['id']]);

    echo json_encode([
        "success" => true,
        "message" => "Location deleted successfully"
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => $e->getMessage()]);
}
