<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once '../auth/connection.php';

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

if ($page < 1) $page = 1;
if ($limit < 1 || $limit > 100) $limit = 25;
$offset = ($page - 1) * $limit;

try {
    $baseJoins = " FROM plots p
              LEFT JOIN users u ON p.farmer_id = u.id
              LEFT JOIN locations l ON p.location_id = l.id
              LEFT JOIN cooperations c ON l.cooperation_id = c.id
              LEFT JOIN regions r ON c.region_id = r.id
              LEFT JOIN states s ON r.state_id = s.id
              LEFT JOIN yields y1 ON p.id = y1.plot_id AND y1.year = 2024 AND y1.season = '1'
              LEFT JOIN yields y2 ON p.id = y2.plot_id AND y2.year = 2024 AND y2.season = '2'
              LEFT JOIN yields y3 ON p.id = y3.plot_id AND y3.year = 2025 AND y3.season = '1'
              LEFT JOIN yields y4 ON p.id = y4.plot_id AND y4.year = 2025 AND y4.season = '2'
              LEFT JOIN yields y5 ON p.id = y5.plot_id AND y5.year = 2026 AND y5.season = '1'
              LEFT JOIN yields y6 ON p.id = y6.plot_id AND y6.year = 2026 AND y6.season = '2'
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

    if ($summaryOnly) {
        // Return all unpaginated data but stripped down for charts
        $selectCols = "SELECT p.id, p.region, r.region_name as full_region, r.authority, 
                      y1.yield_kg as season1_2024, y2.yield_kg as season2_2024,
                      y3.yield_kg as season1_2025, y4.yield_kg as season2_2025,
                      y5.yield_kg as season1_2026, y6.yield_kg as season2_2026,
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
              y1.yield_kg as season1_2024, y2.yield_kg as season2_2024,
              y3.yield_kg as season1_2025, y4.yield_kg as season2_2025,
              y5.yield_kg as season1_2026, y6.yield_kg as season2_2026";
              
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