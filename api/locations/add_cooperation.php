<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

// Connection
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

if (!$input || !isset($input->cooperation_code) || !isset($input->cooperation_name) || !isset($input->region_id)) {
    die(json_encode(["error" => "All fields required"]));
}

try {
    $stmt = $conn->prepare("INSERT INTO cooperations (cooperation_code, cooperation_name, region_id) VALUES (?, ?, ?)");
    $stmt->execute([strtoupper($input->cooperation_code), $input->cooperation_name, $input->region_id]);

    echo json_encode([
        "success" => true,
        "cooperation_id" => $conn->lastInsertId()
    ]);
} catch (PDOException $e) {
    if ($e->getCode() == 23000) {
        echo json_encode(["error" => "Cooperation already exists"]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => $e->getMessage()]);
    }
}
?>