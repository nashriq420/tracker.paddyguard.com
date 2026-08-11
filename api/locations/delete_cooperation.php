<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

// Connection is already established in connection.php
require_once __DIR__ . '/../auth/connection.php';
if (!isset($conn)) {
    die(json_encode(["error" => "Database connection failed"]));
}

require_once(__DIR__ . '/../config/database.php');

// Verify token using centralized function
$decoded = verifyToken();

if (!$decoded || !isset($decoded['user_id']) || $decoded['role'] !== 'admin') {
    http_response_code(403);
    die(json_encode(["error" => "Access denied"]));
}

$input = json_decode(file_get_contents("php://input"));

if (!$input || !isset($input->id)) {
    die(json_encode(["error" => "Cooperation ID required"]));
}

try {
    // Soft delete
    $stmt = $conn->prepare("UPDATE cooperations SET is_active = 0 WHERE id = ?");
    $stmt->execute([$input->id]);

    echo json_encode(["success" => true, "message" => "Cooperation deleted"]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => $e->getMessage()]);
}
?>