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

require_once(__DIR__ . '/../logs/log_activity.php');

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch(PDOException $e) {
    die(json_encode(["error" => "Connection failed: " . $e->getMessage()]));
}

$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;

if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["error" => "No token provided"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);

if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["error" => "Invalid token"]));
}

$user_id = $decoded['user_id'];
$role = $decoded['role'];

if ($role !== 'admin' && $role !== 'region_manager') {
    http_response_code(403);
    die(json_encode(["error" => "Access denied"]));
}

$input = file_get_contents("php://input");
$data = json_decode($input);

if (!$data || !isset($data->name) || !isset($data->phone) || !isset($data->password) || !isset($data->role)) {
    die(json_encode(["error" => "Missing required fields: name, phone, password, role"]));
}

$hashed_password = password_hash($data->password, PASSWORD_BCRYPT);

try {
    $checkStmt = $conn->prepare("SELECT id FROM users WHERE phone = ?");
    $checkStmt->execute([$data->phone]);
    
    if ($checkStmt->rowCount() > 0) {
        die(json_encode(["error" => "Phone number already exists"]));
    }
    
    $stmt = $conn->prepare("INSERT INTO users (name, phone, password, role, location_id, created_by) 
                           VALUES (?, ?, ?, ?, ?, ?)");
    
    $location_id = isset($data->location_id) ? $data->location_id : null;
    
    $result = $stmt->execute([
        $data->name,
        $data->phone,
        $hashed_password,
        $data->role,
        $location_id,
        $user_id
    ]);
    
    if ($result) {
        echo json_encode([
            "success" => true,
            "message" => "User created successfully",
            "user_id" => $conn->lastInsertId()
        ]);
    } else {
        echo json_encode(["error" => "Failed to create user"]);
    }
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}

// After successful user creation:
if ($result) {
    // Log the activity
    logActivity(
        $conn,
        $user_id, // Current user (admin/manager) ID
        $decoded['name'] ?? 'Unknown', // Current user name
        $role, // Current user role
        'create_user',
        "Created new {$data->role} user: {$data->name}",
        [
            'entity_type' => 'user',
            'entity_id' => $conn->lastInsertId(),
            'entity_name' => $data->name,
            'new_value' => [
                'name' => $data->name,
                'phone' => $data->phone,
                'role' => $data->role,
                'location_id' => $location_id
            ]
        ]
    );
    
    echo json_encode([
        "success" => true,
        "message" => "User created successfully",
        "user_id" => $conn->lastInsertId()
    ]);
}
?>