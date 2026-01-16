<?php
// api/logs/get_logs.php
error_reporting(E_ALL);
ini_set('display_errors', 0);

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: https://tracker.paddyguard.com');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit();

require_once '../auth/connection.php';

// 1. Verify Token
$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;
if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["success" => false, "error" => "No token provided"]));
}

try {
    // 2. Check Database Table
    $checkTable = $conn->query("SHOW TABLES LIKE 'activity_logs'");
    
    if ($checkTable->rowCount() > 0) {
        
        // Get pagination and filter parameters
        $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 100;
        $offset = isset($_GET['offset']) ? (int)$_GET['offset'] : 0;
        $activityType = isset($_GET['activity_type']) ? trim($_GET['activity_type']) : '';
        $userId = isset($_GET['user_id']) ? (int)$_GET['user_id'] : 0;
        $dateFrom = isset($_GET['date_from']) ? trim($_GET['date_from']) : '';
        $dateTo = isset($_GET['date_to']) ? trim($_GET['date_to']) : '';
        
        // Build Query
        $query = "SELECT * FROM activity_logs WHERE 1=1";
        $params = [];

        // Apply Activity Type Filter (FIXED: was checking 'action', should be 'activity_type')
        if (!empty($activityType)) { 
            $query .= " AND action_type = ?"; 
            $params[] = $activityType; 
        }
        
        // Apply User ID Filter
        if (!empty($userId)) { 
            $query .= " AND user_id = ?"; 
            $params[] = $userId; 
        }
        
        // Apply Date From Filter (NEW)
        if (!empty($dateFrom)) {
            $query .= " AND DATE(created_at) >= ?";
            $params[] = $dateFrom;
        }
        
        // Apply Date To Filter (NEW)
        if (!empty($dateTo)) {
            $query .= " AND DATE(created_at) <= ?";
            $params[] = $dateTo;
        }
        
        // Get total count (for pagination) - BEFORE adding LIMIT
        $countQuery = "SELECT COUNT(*) as total FROM activity_logs WHERE 1=1";
        $countParams = [];
        
        if (!empty($activityType)) { 
            $countQuery .= " AND action_type = ?"; 
            $countParams[] = $activityType; 
        }
        if (!empty($userId)) { 
            $countQuery .= " AND user_id = ?"; 
            $countParams[] = $userId; 
        }
        if (!empty($dateFrom)) {
            $countQuery .= " AND DATE(created_at) >= ?";
            $countParams[] = $dateFrom;
        }
        if (!empty($dateTo)) {
            $countQuery .= " AND DATE(created_at) <= ?";
            $countParams[] = $dateTo;
        }
        
        $countStmt = $conn->prepare($countQuery);
        $countStmt->execute($countParams);
        $totalCount = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];
        
        // Add ordering and pagination to main query
        $query .= " ORDER BY created_at DESC LIMIT ? OFFSET ?";
        $params[] = $limit;
        $params[] = $offset;
        
        // Execute main query
        $stmt = $conn->prepare($query);
        $stmt->execute($params);
        $dbLogs = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Normalize logs for frontend
        $normalizedLogs = [];
        foreach ($dbLogs as $log) {
            // Parse JSON data from SQL column 'additional_data'
            $extraData = json_decode($log['additional_data'] ?? '{}', true);

            $normalizedLogs[] = [
                'id' => $log['id'],
                'created_at' => $log['created_at'],
                'user_name' => $log['user_name'] ?? 'Unknown',
                'user_role' => $log['user_role'] ?? 'unknown',
                'action_type' => $log['action_type'] ?? 'UNKNOWN',
                'description' => $log['description'] ?? '',
                'ip_address' => $log['ip_address'] ?? 'N/A',
                'new_values' => $extraData,
                'entity_type' => 'DB', 
                'source' => 'database'
            ];
        }

        echo json_encode([
            "success" => true,
            "logs" => $normalizedLogs,
            "total" => $totalCount,
            "limit" => $limit,
            "offset" => $offset,
            "filters_applied" => [
                'activity_type' => $activityType ?: 'none',
                'user_id' => $userId ?: 'none',
                'date_from' => $dateFrom ?: 'none',
                'date_to' => $dateTo ?: 'none'
            ]
        ]);
        
    } else {
        // 3. Fallback: Table missing
        echo json_encode([
            "success" => false, 
            "error" => "Table 'activity_logs' not found. Please import the SQL file."
        ]);
    }

} catch (Exception $e) {
    error_log("Activity Logs Error: " . $e->getMessage()); // Log to PHP error log
    http_response_code(500);
    echo json_encode([
        "success" => false, 
        "error" => "Database error: " . $e->getMessage()
    ]);
}
?>