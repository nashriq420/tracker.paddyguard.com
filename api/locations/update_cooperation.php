<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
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
} catch (PDOException $e) {
    die(json_encode(["error" => "Connection failed"]));
}

$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;
if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["error" => "No token"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);
if (!$decoded || $decoded['role'] !== 'admin') {
    http_response_code(403);
    die(json_encode(["error" => "Access denied"]));
}

$input = json_decode(file_get_contents("php://input"));

if (!$input || !isset($input->id) || !isset($input->cooperation_code) || !isset($input->cooperation_name) || !isset($input->region_id)) {
    die(json_encode(["error" => "All fields required"]));
}

try {
    $stmt = $conn->prepare("UPDATE cooperation SET cooperation_code = ?, cooperation_name = ?, region_id = ? WHERE id = ?");
    $stmt->execute([strtoupper($input->cooperation_code), $input->cooperation_name, $input->authority, $input->region_id, $input->id]);

    echo json_encode(["success" => true, "message" => "Cooperation updated"]);
} catch (PDOException $e) {
    if ($e->getCode() == 23000) {
        echo json_encode(["error" => "Cooperation already exists"]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => $e->getMessage()]);
    }
}
?>