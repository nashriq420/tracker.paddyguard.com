<?php
// api/admin/delete_user.php - WITH LOGGING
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
    die(json_encode(["error" => "No token provided"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);

if (!$decoded || !isset($decoded['user_id']) || $decoded['role'] !== 'admin') {
    http_response_code(403);
    die(json_encode(["error" => "Access denied"]));
}

// Get admin info
$adminStmt = $conn->prepare("SELECT name, role FROM users WHERE id = ?");
$adminStmt->execute([$decoded['user_id']]);
$admin = $adminStmt->fetch(PDO::FETCH_ASSOC);

$input = file_get_contents("php://input");
$data = json_decode($input);

if (!$data || !isset($data->user_id)) {
    die(json_encode(["error" => "User ID required"]));
}

try {
    // Get user info before deletion for logging
    $userStmt = $conn->prepare("SELECT name, phone, role FROM users WHERE id = ?");
    $userStmt->execute([$data->user_id]);
    $deletedUser = $userStmt->fetch(PDO::FETCH_ASSOC);
    
    if (!$deletedUser) {
        die(json_encode(["error" => "User not found"]));
    }
    
    // Count related data
    $plotStmt = $conn->prepare("SELECT COUNT(*) as count FROM plots WHERE farmer_id = ?");
    $plotStmt->execute([$data->user_id]);
    $plotCount = $plotStmt->fetch(PDO::FETCH_ASSOC)['count'];
    
    // Delete user
    $stmt = $conn->prepare("DELETE FROM users WHERE id = ? AND role != 'admin'");
    $stmt->execute([$data->user_id]);
    
    // Log critical deletion event
    logCriticalEvent(
        $conn,
        'user_deleted',
        "User deleted: {$deletedUser['name']} ({$deletedUser['role']})",
        $decoded['user_id'],
        'high'
    );
    
    // Log regular activity
    logActivity(
        $conn,
        $decoded['user_id'],
        $admin['name'],
        $admin['role'],
        'delete_user',
        "Deleted user: {$deletedUser['name']}",
        [
            'deleted_user_id' => $data->user_id,
            'deleted_user_name' => $deletedUser['name'],
            'deleted_user_phone' => $deletedUser['phone'],
            'deleted_user_role' => $deletedUser['role'],
            'plots_affected' => $plotCount
        ]
    );
    
    echo json_encode(["success" => true, "message" => "User deleted"]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => $e->getMessage()]);
}
?>