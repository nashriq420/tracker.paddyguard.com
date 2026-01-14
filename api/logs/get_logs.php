<?php
// api/logs/get_logs.php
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
    die(json_encode(["error" => "Connection failed"]));
}

// Verify token
$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;

if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["error" => "No token"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);

if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["error" => "Invalid token"]));
}

$user_id = $decoded['user_id'];
$role = $decoded['role'];

try {
    // Get filters from query params
    $activity_type = $_GET['activity_type'] ?? null;
    $user_filter = $_GET['user_id'] ?? null;
    $date_from = $_GET['date_from'] ?? null;
    $date_to = $_GET['date_to'] ?? null;
    $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 100;
    $offset = isset($_GET['offset']) ? (int)$_GET['offset'] : 0;
    
    // Build query based on role
    $query = "SELECT 
                al.*,
                u.phone as user_phone,
                l.location_name,
                c.cooperation_name
              FROM activity_logs al
              LEFT JOIN users u ON al.user_id = u.id
              LEFT JOIN locations l ON al.location_id = l.id
              LEFT JOIN cooperations c ON l.cooperation_id = c.id
              WHERE 1=1";
    
    $params = [];
    
    // Role-based filtering
    if ($role === 'region_manager') {
        // Get region manager's region
        $regionStmt = $conn->prepare("
            SELECT COALESCE(r.authority, u.region) as region_name
            FROM users u
            LEFT JOIN locations l ON u.location_id = l.id
            LEFT JOIN cooperations c ON l.cooperation_id = c.id
            LEFT JOIN regions r ON c.region_id = r.id
            WHERE u.id = ?
        ");
        $regionStmt->execute([$user_id]);
        $regionData = $regionStmt->fetch(PDO::FETCH_ASSOC);
        
        if ($regionData && $regionData['region_name']) {
            // Show logs from their region
            $query .= " AND (al.region_name = ? OR al.user_id = ?)";
            $params[] = $regionData['region_name'];
            $params[] = $user_id;
        } else {
            // Show only their own logs
            $query .= " AND al.user_id = ?";
            $params[] = $user_id;
        }
    } elseif ($role === 'farmer') {
        // Farmers can only see their own logs
        $query .= " AND al.user_id = ?";
        $params[] = $user_id;
    }
    // Admin sees all logs (no additional filter)
    
    // Apply filters
    if ($activity_type) {
        $query .= " AND al.activity_type = ?";
        $params[] = $activity_type;
    }
    
    if ($user_filter) {
        $query .= " AND al.user_id = ?";
        $params[] = $user_filter;
    }
    
    if ($date_from) {
        $query .= " AND al.created_at >= ?";
        $params[] = $date_from . ' 00:00:00';
    }
    
    if ($date_to) {
        $query .= " AND al.created_at <= ?";
        $params[] = $date_to . ' 23:59:59';
    }
    
    // Get total count
    $countQuery = "SELECT COUNT(*) as total FROM (" . $query . ") as filtered_logs";
    $countStmt = $conn->prepare($countQuery);
    $countStmt->execute($params);
    $totalCount = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];
    
    // Add ordering and pagination
    $query .= " ORDER BY al.created_at DESC LIMIT ? OFFSET ?";
    $params[] = $limit;
    $params[] = $offset;
    
    $stmt = $conn->prepare($query);
    $stmt->execute($params);
    
    $logs = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Parse JSON fields
    foreach ($logs as &$log) {
        if ($log['old_value']) {
            $log['old_value'] = json_decode($log['old_value'], true);
        }
        if ($log['new_value']) {
            $log['new_value'] = json_decode($log['new_value'], true);
        }
    }
    
    echo json_encode([
        "success" => true,
        "logs" => $logs,
        "total" => $totalCount,
        "limit" => $limit,
        "offset" => $offset
    ]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => $e->getMessage()]);
}
?>