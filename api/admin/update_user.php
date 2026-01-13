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

if (!$input || !isset($input->user_id) || !isset($input->name) || !isset($input->phone)) {
    die(json_encode(["error" => "Missing required fields"]));
}

try {
    if (isset($input->password) && !empty($input->password)) {
        $query = "UPDATE users SET name = ?, phone = ?, password = ?, role = ?, location_id = ? WHERE id = ?";
        $hashed = password_hash($input->password, PASSWORD_BCRYPT);
        $stmt = $conn->prepare($query);
        $stmt->execute([
            $input->name, 
            $input->phone, 
            $hashed, 
            $input->role, 
            $input->location_id ?? null, 
            $input->user_id
        ]);
    } else {
        $query = "UPDATE users SET name = ?, phone = ?, role = ?, location_id = ? WHERE id = ?";
        $stmt = $conn->prepare($query);
        $stmt->execute([
            $input->name, 
            $input->phone, 
            $input->role, 
            $input->location_id ?? null, 
            $input->user_id
        ]);
    }
    
    echo json_encode(["success" => true, "message" => "User updated"]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => $e->getMessage()]);
}
?>