<?php
// api/logs/get_logs.php
error_reporting(E_ALL);
ini_set('display_errors', 0);

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once __DIR__ . '/../auth/connection.php';

// 1. Verify Token
$decoded = verifyToken();

try {
    // 2. Check Database Table
    $checkTable = $conn->query("SHOW TABLES LIKE 'activity_logs'");

    if ($checkTable->rowCount() > 0) {
        // Get pagination and filter parameters
        $limit = isset($_GET['limit']) ? (int) $_GET['limit'] : 10;
        if ($limit < 1 || $limit > 200) $limit = 10;
        $offset = isset($_GET['offset']) ? max(0, (int) $_GET['offset']) : 0;
        $activityType = isset($_GET['activity_type']) ? trim($_GET['activity_type']) : '';
        $userId = isset($_GET['user_id']) ? (int) $_GET['user_id'] : 0;
        $dateFrom = isset($_GET['date_from']) ? trim($_GET['date_from']) : '';
        $dateTo = isset($_GET['date_to']) ? trim($_GET['date_to']) : '';

        // Shared WHERE clause (index-friendly date comparisons)
        $whereClause = " WHERE 1=1";
        $filterParams = [];

        if (!empty($activityType)) {
            $whereClause .= " AND activity_type = ?";
            $filterParams[] = $activityType;
        }
        if (!empty($userId)) {
            $whereClause .= " AND user_id = ?";
            $filterParams[] = $userId;
        }
        if (!empty($dateFrom)) {
            $whereClause .= " AND created_at >= ?";
            $filterParams[] = $dateFrom . ' 00:00:00';
        }
        if (!empty($dateTo)) {
            $whereClause .= " AND created_at < DATE_ADD(?, INTERVAL 1 DAY)";
            $filterParams[] = $dateTo;
        }

        // Single query for total count + today / week / active user stats
        $todayStart = date('Y-m-d') . ' 00:00:00';
        $weekStart = date('Y-m-d', strtotime('-7 days')) . ' 00:00:00';

        $statsQuery = "SELECT
                COUNT(*) as total,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as today_count,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as week_count,
                COUNT(DISTINCT user_id) as active_users
            FROM activity_logs" . $whereClause;

        $statsStmt = $conn->prepare($statsQuery);
        $statsStmt->execute(array_merge([$todayStart, $weekStart], $filterParams));
        $statsRow = $statsStmt->fetch(PDO::FETCH_ASSOC);

        $totalCount = (int) ($statsRow['total'] ?? 0);
        $logStats = [
            'today' => (int) ($statsRow['today_count'] ?? 0),
            'week' => (int) ($statsRow['week_count'] ?? 0),
            'active_users' => (int) ($statsRow['active_users'] ?? 0)
        ];

        // Main paginated query
        $query = "SELECT * FROM activity_logs" . $whereClause . " ORDER BY created_at DESC LIMIT ? OFFSET ?";
        $stmt = $conn->prepare($query);

        $idx = 1;
        foreach ($filterParams as $param) {
            $stmt->bindValue($idx++, $param);
        }
        $stmt->bindValue($idx++, $limit, PDO::PARAM_INT);
        $stmt->bindValue($idx, $offset, PDO::PARAM_INT);

        $stmt->execute();
        $dbLogs = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Normalize logs for frontend
        $normalizedLogs = [];
        foreach ($dbLogs as $log) {
            $extraData = json_decode($log['additional_data'] ?? '{}', true);

            $normalizedLogs[] = [
                'id' => $log['id'],
                'created_at' => $log['created_at'],
                'user_id' => $log['user_id'] ?? null,
                'user_name' => $log['user_name'] ?? 'Unknown',
                'user_role' => $log['user_role'] ?? 'unknown',
                'activity_type' => $log['activity_type'] ?? 'UNKNOWN',
                'description' => $log['activity_description'] ?? $log['description'] ?? '',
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
            "stats" => $logStats,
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
        echo json_encode([
            "success" => false,
            "error" => "Table 'activity_logs' not found. Please import the SQL file."
        ]);
    }
} catch (Exception $e) {
    error_log("Activity Logs Error: " . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "error" => "Database error: " . $e->getMessage()
    ]);
}
?>
