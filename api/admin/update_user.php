<?php
// api/admin/update_user.php - WITH LOGGING
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: https://tracker.paddyguard.com');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once '../auth/connection.php';

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch(PDOException $e) {
    die(json_encode(["error" => "Connection failed"]));
}

require_once(__DIR__ . '/../logs/log_activity.php');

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

// Get admin info
$adminStmt = $conn->prepare("SELECT name, role FROM users WHERE id = ?");
$adminStmt->execute([$decoded['user_id']]);
$admin = $adminStmt->fetch(PDO::FETCH_ASSOC);

$input = json_decode(file_get_contents("php://input"));

if (!$input || !isset($input->user_id) || !isset($input->name) || !isset($input->phone)) {
    die(json_encode(["error" => "Missing required fields"]));
}

// Get old user data for logging
$oldDataStmt = $conn->prepare("SELECT name, phone, role, location_id FROM users WHERE id = ?");
$oldDataStmt->execute([$input->user_id]);
$oldData = $oldDataStmt->fetch(PDO::FETCH_ASSOC);

try {
    if (isset($input->password) && !empty($input->password)) {
        $query = "UPDATE users SET name = ?, phone = ?, password = ?, role = ?, location_id = ? WHERE id = ?";
        $hashed = password_hash($input->password, PASSWORD_BCRYPT);
        $stmt = $conn->prepare($query);
        $result = $stmt->execute([
            $input->name, 
            $input->phone, 
            $hashed, 
            $input->role, 
            $input->location_id ?? null, 
            $input->user_id
        ]);
        
        $changes = ['password' => 'changed'];
    } else {
        $query = "UPDATE users SET name = ?, phone = ?, role = ?, location_id = ? WHERE id = ?";
        $stmt = $conn->prepare($query);
        $result = $stmt->execute([
            $input->name, 
            $input->phone, 
            $input->role, 
            $input->location_id ?? null, 
            $input->user_id
        ]);
        
        $changes = [];
    }
    
    // Track what changed
    if ($oldData['name'] !== $input->name) $changes['name'] = "{$oldData['name']} → {$input->name}";
    if ($oldData['phone'] !== $input->phone) $changes['phone'] = "{$oldData['phone']} → {$input->phone}";
    if ($oldData['role'] !== $input->role) $changes['role'] = "{$oldData['role']} → {$input->role}";
    if ($oldData['location_id'] != ($input->location_id ?? null)) $changes['location_id'] = "changed";
    
    // Log user update
    logActivity(
        $conn,
        $decoded['user_id'],
        $admin['name'],
        $admin['role'],
        'update_user',
        "Updated user: {$input->name}",
        [
            'target_user_id' => $input->user_id,
            'target_user_name' => $input->name,
            'changes' => $changes
        ]
    );
    
    echo json_encode(["success" => true, "message" => "User updated"]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => $e->getMessage()]);
}
?>