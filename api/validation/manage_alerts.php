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

// Verify token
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

// Get input
$input = json_decode(file_get_contents("php://input"), true);

if (!isset($input['action']) || !isset($input['alert_id'])) {
    http_response_code(400);
    die(json_encode(["error" => "Action and alert_id required"]));
}

$action = $input['action'];
$alert_id = $input['alert_id'];
$notes = $input['notes'] ?? null;

try {
    switch ($action) {
        case 'resolve':
            // Mark alert as resolved (data is valid)
            $stmt = $conn->prepare("
                UPDATE validation_alerts 
                SET status = 'resolved', 
                    resolved_by = ?, 
                    resolved_at = NOW(),
                    resolution_notes = ?
                WHERE id = ?
            ");
            $stmt->execute([$user_id, $notes, $alert_id]);
            
            echo json_encode([
                "success" => true,
                "message" => "Alert marked as resolved"
            ]);
            break;
            
        case 'flag':
            // Flag alert for admin review
            $stmt = $conn->prepare("
                UPDATE validation_alerts 
                SET status = 'flagged',
                    resolved_by = ?,
                    resolved_at = NOW(),
                    resolution_notes = ?
                WHERE id = ?
            ");
            $stmt->execute([$user_id, $notes, $alert_id]);
            
            echo json_encode([
                "success" => true,
                "message" => "Alert flagged for review"
            ]);
            break;
            
        case 'ignore':
            // Ignore alert (only for admins)
            if ($role !== 'admin') {
                http_response_code(403);
                die(json_encode(["error" => "Only admins can ignore alerts"]));
            }
            
            $stmt = $conn->prepare("
                UPDATE validation_alerts 
                SET status = 'ignored',
                    resolved_by = ?,
                    resolved_at = NOW(),
                    resolution_notes = ?
                WHERE id = ?
            ");
            $stmt->execute([$user_id, $notes, $alert_id]);
            
            echo json_encode([
                "success" => true,
                "message" => "Alert ignored"
            ]);
            break;
            
        case 'reopen':
            // Reopen alert
            $stmt = $conn->prepare("
                UPDATE validation_alerts 
                SET status = 'pending',
                    resolved_by = NULL,
                    resolved_at = NULL,
                    resolution_notes = NULL
                WHERE id = ?
            ");
            $stmt->execute([$alert_id]);
            
            echo json_encode([
                "success" => true,
                "message" => "Alert reopened"
            ]);
            break;
            
        case 'bulk_resolve':
            // Resolve multiple alerts at once
            if (!isset($input['alert_ids']) || !is_array($input['alert_ids'])) {
                http_response_code(400);
                die(json_encode(["error" => "alert_ids array required for bulk operations"]));
            }
            
            $placeholders = str_repeat('?,', count($input['alert_ids']) - 1) . '?';
            $stmt = $conn->prepare("
                UPDATE validation_alerts 
                SET status = 'resolved',
                    resolved_by = ?,
                    resolved_at = NOW(),
                    resolution_notes = ?
                WHERE id IN ($placeholders)
            ");
            
            $params = array_merge([$user_id, $notes], $input['alert_ids']);
            $stmt->execute($params);
            
            echo json_encode([
                "success" => true,
                "message" => count($input['alert_ids']) . " alerts resolved",
                "count" => $stmt->rowCount()
            ]);
            break;
            
        default:
            http_response_code(400);
            echo json_encode(["error" => "Invalid action"]);
    }
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>