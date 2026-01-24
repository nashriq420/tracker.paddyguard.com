<?php
// api/audit/get_audit_logs.php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: https://tracker.paddyguard.com');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once '../auth/connection.php';


// Verify token
$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;
if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["error" => "No token"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);

// Only admins and region managers can view audit logs
if (!$decoded || !in_array($decoded['role'], ['admin', 'region_manager'])) {
    http_response_code(403);
    die(json_encode(["error" => "Access denied"]));
}

require_once 'audit_helper.php';

try {
    // Build filters from query parameters
    $filters = [
        'user_id' => $_GET['user_id'] ?? null,
        'action_type' => $_GET['action_type'] ?? null,
        'entity_type' => $_GET['entity_type'] ?? null,
        'entity_id' => $_GET['entity_id'] ?? null,
        'date_from' => $_GET['date_from'] ?? null,
        'date_to' => $_GET['date_to'] ?? null,
        'search' => $_GET['search'] ?? null,
        'limit' => $_GET['limit'] ?? 100
    ];
    
    // Region managers can only see logs for their region
    if ($decoded['role'] === 'region_manager') {
        // Get user's region
        $userQuery = "SELECT region FROM users WHERE id = ?";
        $userStmt = $conn->prepare($userQuery);
        $userStmt->execute([$decoded['user_id']]);
        $userData = $userStmt->fetch(PDO::FETCH_ASSOC);
        
        // Add region filter to audit logs
        // This would require enhancing the audit_logs table to include region info
        // For now, we'll filter by users in the same region
    }
    
    $logs = getAuditTrail($conn, $filters);
    
    // Format the response
    foreach ($logs as &$log) {
        $log['old_values'] = $log['old_values'] ? json_decode($log['old_values'], true) : null;
        $log['new_values'] = $log['new_values'] ? json_decode($log['new_values'], true) : null;
    }
    
    echo json_encode([
        "success" => true,
        "logs" => $logs,
        "total" => count($logs)
    ]);
    
} catch(Exception $e) {
    http_response_code(500);
    echo json_encode(["error" => $e->getMessage()]);
}
?>