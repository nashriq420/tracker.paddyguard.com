<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://localhost:8080');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

// Database connection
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

// Get input
$input = file_get_contents("php://input");
$data = json_decode($input);

// Validate
if (!$data || !isset($data->phone) || !isset($data->password)) {
    die(json_encode(["error" => "Phone and password required"]));
}

// Query user
$stmt = $conn->prepare("SELECT * FROM users WHERE phone = ?");
$stmt->execute([$data->phone]);
$user = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$user) {
    die(json_encode(["error" => "User not found"]));
}

// Verify password
if (!password_verify($data->password, $user['password'])) {
    die(json_encode(["error" => "Invalid password"]));
}

// Create token
$token = base64_encode(json_encode([
    'user_id' => $user['id'],
    'role' => $user['role'],
    'region' => $user['region']
]));

// Return success
echo json_encode([
    "success" => true,
    "token" => $token,
    "user" => [
        "id" => $user['id'],
        "name" => $user['name'],
        "phone" => $user['phone'],
        "role" => $user['role'],
        "region" => $user['region'],
        "location" => $user['location']
    ]
]);
?>