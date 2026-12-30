<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once __DIR__ . '/../auth/connection.php';

// Connection is already established in connection.php
if (!isset($conn)) {
    die(json_encode(["error" => "Database connection failed"]));
}

// Verify token using centralized function
$decoded = verifyToken();

if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["error" => "Invalid token"]));
}

$user_id = $decoded['user_id'];
$role = $decoded['role'];

$page = isset($_GET['page']) ? (int)$_GET['page'] : 1;
$limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 25;
$search = isset($_GET['search']) ? $_GET['search'] : '';
$regionFilter = isset($_GET['region']) ? $_GET['region'] : '';
$locationFilter = isset($_GET['location']) ? $_GET['location'] : '';
$summaryOnly = isset($_GET['summary_only']) ? (int)$_GET['summary_only'] : 0;
$dropdownOnly = isset($_GET['dropdown']) ? (int)$_GET['dropdown'] : 0;
$selectedYear = isset($_GET['year']) ? (int)$_GET['year'] : (int)date('Y');
$showAll = isset($_GET['show_all']) ? (int)$_GET['show_all'] : 0;

if ($page < 1) $page = 1;
if ($limit < 1 || $limit > 100) $limit = 25;
$selectedYear = max(2019, min(2026, $selectedYear));
$offset = ($page - 1) * $limit;

try {
    $season1Alias = "y_s1";
    $season2Alias = "y_s2";
    $yieldJoins = "
              LEFT JOIN yields {$season1Alias} ON p.id = {$season1Alias}.plot_id AND {$season1Alias}.year = {$selectedYear} AND {$season1Alias}.season = '1'
              LEFT JOIN yields {$season2Alias} ON p.id = {$season2Alias}.plot_id AND {$season2Alias}.year = {$selectedYear} AND {$season2Alias}.season = '2'";
    $yieldSelectSql = "{$season1Alias}.yield_kg as season1_{$selectedYear},
                      {$season2Alias}.yield_kg as season2_{$selectedYear}";

    $baseJoins = " FROM plots p
              LEFT JOIN users u ON p.farmer_id = u.id
              LEFT JOIN locations l ON p.location_id = l.id
              LEFT JOIN cooperations c ON l.cooperation_id = c.id
              LEFT JOIN regions r ON c.region_id = r.id
              LEFT JOIN states s ON r.state_id = s.id" . $yieldJoins . "
              WHERE 1=1";

    $whereClause = "";
    $params = [];

    if (!empty($search)) {
        $whereClause .= " AND (p.plot_lot LIKE ? OR u.name LIKE ?)";
        $params[] = "%$search%";
        $params[] = "%$search%";
    }

    if (!empty($regionFilter)) {
        $whereClause .= " AND (r.region_name = ? OR p.region = ? OR r.authority = ?)";
        $params[] = $regionFilter;
        $params[] = $regionFilter;
        $params[] = $regionFilter;
    }

    if (!empty($locationFilter)) {
        $whereClause .= " AND (l.location_name = ? OR l.id = ? OR p.location = ?)";
        $params[] = $locationFilter;
        $params[] = $locationFilter;
        $params[] = $locationFilter;
    }

    if (!$summaryOnly && !$showAll) {
        $whereClause .= " AND EXISTS (
            SELECT 1
            FROM yields yf
            WHERE yf.plot_id = p.id
              AND yf.year = ?
              AND yf.yield_kg IS NOT NULL
        )";
        $params[] = $selectedYear;
    }

    if ($role === 'region_manager') {
        $userQuery = "SELECT region FROM users WHERE id = ?";
        $userStmt = $conn->prepare($userQuery);
        $userStmt->execute([$user_id]);
        $userData = $userStmt->fetch(PDO::FETCH_ASSOC);

        $whereClause .= " AND (r.authority = ? OR p.region = ?)";
        $params[] = $userData['region'];
        $params[] = $userData['region'];
    } elseif ($role === 'farmer') {
        $whereClause .= " AND p.farmer_id = ?";
        $params[] = $user_id;
    }

    if ($dropdownOnly) {
        $dropStmt = $conn->prepare("
            SELECT p.id, p.plot_lot, u.name AS farmer_name
            FROM plots p
            LEFT JOIN users u ON p.farmer_id = u.id
            ORDER BY p.plot_lot ASC
        ");
        $dropStmt->execute();
        echo json_encode(["success" => true, "plots" => $dropStmt->fetchAll(PDO::FETCH_ASSOC)]);
        exit();
    }

    if ($summaryOnly) {
        // Return all unpaginated data but stripped down for charts
        $selectCols = "SELECT p.id, p.region, r.region_name as full_region, r.authority, 
                      {$yieldSelectSql},
                      p.plot_lot, u.name as farmer_name, l.location_name as location";
        
        $mainQuery = $selectCols . $baseJoins . $whereClause;
        $stmt = $conn->prepare($mainQuery);
        $stmt->execute($params);
        $plots = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        foreach ($plots as &$plot) {
            if (!isset($plot['region']) || empty($plot['region'])) {
                $plot['region'] = $plot['full_region'];
            }
        }
        
        echo json_encode(["success" => true, "plots" => $plots]);
        exit();
    }

    // Count Query
    $countQuery = "SELECT COUNT(DISTINCT p.id) as total" . $baseJoins . $whereClause;
    $countStmt = $conn->prepare($countQuery);
    $countStmt->execute($params);
    $totalCount = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

    $selectCols = "SELECT p.*, u.name as farmer_name, u.phone as farmer_phone,
              COALESCE(l.location_name, p.location) as location_name,
              COALESCE(c.cooperation_name, '') as cooperation_name,
              COALESCE(r.region_name, p.region) as region_name,
              COALESCE(r.authority, p.region) as authority,
              COALESCE(s.state_name, '') as state_name,
              {$yieldSelectSql}";
              
    $mainQuery = $selectCols . $baseJoins . $whereClause . " ORDER BY p.id DESC LIMIT ? OFFSET ?";
    
    $params[] = $limit;
    $params[] = $offset;

    $stmt = $conn->prepare($mainQuery);
    foreach ($params as $key => $value) {
        $paramType = PDO::PARAM_STR;
        if (is_int($value)) {
            $paramType = PDO::PARAM_INT;
        }
        $stmt->bindValue($key + 1, $value, $paramType);
    }
    
    $stmt->execute();
    $plots = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Add legacy fields for compatibility
    foreach ($plots as &$plot) {
        if (!isset($plot['region']) || empty($plot['region'])) {
            $plot['region'] = $plot['region_name'];
        }
        if (!isset($plot['location']) || empty($plot['location'])) {
            $plot['location'] = $plot['location_name'];
        }
    }

    echo json_encode([
        "success" => true, 
        "plots" => $plots,
        "totalCount" => (int)$totalCount,
        "currentPage" => $page,
        "totalPages" => ceil($totalCount / $limit)
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>
