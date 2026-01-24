<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

$host = "localhost";
$db_name = "paddygua_tracker";
$username = "root";
$password = "";

try {
    $conn = new PDO(
        "mysql:host=$host;dbname=$db_name;charset=utf8mb4",
        $username,
        $password,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database connection failed"]);
    exit;
}

/* ---------- AUTH (Admin Only) ---------- */

$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;

if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    echo json_encode(["error" => "No token provided"]);
    exit;
}

$decoded = json_decode(base64_decode($matches[1]), true);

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
