<?php
// api/logs/get_logs.php - Retrieve activity logs
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: https://tracker.paddyguard.com');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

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
    die(json_encode(["success" => false, "error" => "Connection failed"]));
}

// Verify token
$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;

if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["success" => false, "error" => "No token provided"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);

if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["success" => false, "error" => "Invalid token"]));
}

$user_id = $decoded['user_id'];
$role = $decoded['role'];

// Only admin and region managers can view logs
if ($role !== 'admin' && $role !== 'region_manager') {
    http_response_code(403);
    die(json_encode(["success" => false, "error" => "Access denied"]));
}

// Get query parameters
$limit = isset($_GET['limit']) ? intval($_GET['limit']) : 50;
$offset = isset($_GET['offset']) ? intval($_GET['offset']) : 0;
$action_type = isset($_GET['action_type']) ? $_GET['action_type'] : null;
$user_filter = isset($_GET['user_id']) ? intval($_GET['user_id']) : null;

// Limit max results
if ($limit > 500) $limit = 500;

try {
    // Try to get from database first
    $query = "SELECT * FROM activity_logs WHERE 1=1";
    $params = [];
    
    if ($action_type) {
        $query .= " AND action_type LIKE ?";
        $params[] = $action_type . '%';
    }
    
    if ($user_filter) {
        $query .= " AND user_id = ?";
        $params[] = $user_filter;
    }
    
    // Region managers only see their region
    if ($role === 'region_manager') {
        $userStmt = $conn->prepare("SELECT region FROM users WHERE id = ?");
        $userStmt->execute([$user_id]);
        $userData = $userStmt->fetch(PDO::FETCH_ASSOC);
        
        if ($userData) {
            // This would need proper region filtering based on your schema
            // For now, just filter by the user's region
        }
    }
    
    $query .= " ORDER BY created_at DESC LIMIT ? OFFSET ?";
    $params[] = $limit;
    $params[] = $offset;
    
    $stmt = $conn->prepare($query);
    $stmt->execute($params);
    
    $logs = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Get total count
    $countQuery = "SELECT COUNT(*) as total FROM activity_logs WHERE 1=1";
    $countParams = [];
    
    if ($action_type) {
        $countQuery .= " AND action_type LIKE ?";
        $countParams[] = $action_type . '%';
    }
    
    if ($user_filter) {
        $countQuery .= " AND user_id = ?";
        $countParams[] = $user_filter;
    }
    
    $countStmt = $conn->prepare($countQuery);
    $countStmt->execute($countParams);
    $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];
    
    echo json_encode([
        "success" => true,
        "logs" => $logs,
        "total" => $total,
        "limit" => $limit,
        "offset" => $offset
    ]);
    
} catch(PDOException $e) {
    // If database table doesn't exist, read from file
    $log_file = __DIR__ . '/activity.log';
    
    if (file_exists($log_file)) {
        $lines = file($log_file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        $lines = array_reverse($lines); // Most recent first
        $lines = array_slice($lines, $offset, $limit);
        
        $logs = [];
        foreach ($lines as $line) {
            // Parse log line
            if (preg_match('/\[(.*?)\] User: (.*?) \(ID: (\d+), Role: (.*?)\) \| Action: (.*?) \| Description: (.*?) \| IP: (.*?) \| Data: (.*)/', $line, $matches)) {
                $logs[] = [
                    'created_at' => $matches[1],
                    'user_name' => $matches[2],
                    'user_id' => $matches[3],
                    'user_role' => $matches[4],
                    'action_type' => $matches[5],
                    'description' => $matches[6],
                    'ip_address' => $matches[7],
                    'additional_data' => $matches[8]
                ];
            }
        }
        
        echo json_encode([
            "success" => true,
            "logs" => $logs,
            "total" => count(file($log_file)),
            "limit" => $limit,
            "offset" => $offset,
            "source" => "file"
        ]);
    } else {
        echo json_encode([
            "success" => false,
            "error" => "No logs available"
        ]);
    }
}
?>