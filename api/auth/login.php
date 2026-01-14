<?php
// api/auth/login.php - UPDATED VERSION WITH LOGGING
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: https://tracker.paddyguard.com');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

$host = "localhost";
$db_name = "paddygua_tracker";
$username = "paddygua_tracker_user";
$password = "~HYGPSd_OS,2kzQ]";

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch(PDOException $e) {
    die(json_encode(["error" => "Connection failed"]));
}

// Include logging function
require_once(__DIR__ . '/../logs/log_activity.php');

$input = file_get_contents("php://input");
$data = json_decode($input);

if (!$data || !isset($data->phone) || !isset($data->password)) {
    die(json_encode(["error" => "Phone and password required"]));
}

// Query user with location info
$stmt = $conn->prepare("
    SELECT u.*, 
           l.id as location_id,
           COALESCE(r.authority, u.region) as region_name
    FROM users u
    LEFT JOIN locations l ON u.location_id = l.id
    LEFT JOIN cooperations c ON l.cooperation_id = c.id
    LEFT JOIN regions r ON c.region_id = r.id
    WHERE u.phone = ?
");
$stmt->execute([$data->phone]);
$user = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$user) {
    // Log failed login attempt
    $ip = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    error_log("Failed login attempt for phone: {$data->phone} from IP: {$ip}");
    die(json_encode(["error" => "User not found"]));
}

if (!password_verify($data->password, $user['password'])) {
    // Log failed login attempt
    logActivity(
        $conn,
        $user['id'],
        $user['name'],
        $user['role'],
        'login',
        "Failed login attempt - incorrect password",
        [
            'location_id' => $user['location_id'],
            'region_name' => $user['region_name']
        ]
    );
    die(json_encode(["error" => "Invalid password"]));
}

// Create token
$token = base64_encode(json_encode([
    'user_id' => $user['id'],
    'role' => $user['role'],
    'region' => $user['region']
]));

// Log successful login
logActivity(
    $conn,
    $user['id'],
    $user['name'],
    $user['role'],
    'login',
    "User logged in successfully",
    [
        'location_id' => $user['location_id'],
        'region_name' => $user['region_name']
    ]
);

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