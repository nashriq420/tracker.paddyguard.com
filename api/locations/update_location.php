<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: PUT, OPTIONS');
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

if (
    !$data ||
    empty($data['id']) ||
    empty($data['cooperation_id']) ||
    empty($data['location_name'])
) {
    http_response_code(400);
    echo json_encode(["error" => "id, cooperation_id and location_name are required"]);
    exit;
}

try {
    $stmt = $conn->prepare("
        UPDATE locations
        SET cooperation_id = ?, location_name = ?
        WHERE id = ? AND is_active = 1
    ");

    $stmt->execute([
        $data['cooperation_id'],
        trim($data['location_name']),
        $data['id']
    ]);

    echo json_encode([
        "success" => true,
        "message" => "Location updated successfully"
    ]);

} catch (PDOException $e) {
    if ($e->getCode() == 23000) {
        http_response_code(409);
        echo json_encode(["error" => "Duplicate location under the same PPK"]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => $e->getMessage()]);
    }
}
