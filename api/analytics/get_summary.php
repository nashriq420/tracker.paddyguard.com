<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once __DIR__ . '/../auth/connection.php';
require_once __DIR__ . '/cache.php';

if (!isset($conn)) {
    die(json_encode(["error" => "Database connection failed"]));
}

$decoded = verifyToken();
if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["error" => "Invalid token"]));
}

$userId = (int)$decoded['user_id'];
$role = $decoded['role'];
$year = isset($_GET['year']) ? (int)$_GET['year'] : (int)date('Y');
$year = max(2019, min(2026, $year));
$region = $_GET['region'] ?? '';

try {
    $where = "WHERE 1=1";
    $params = [];
    $scopeKeyParts = ["year_{$year}", "role_{$role}", "user_{$userId}"];

    if ($region !== '') {
        $where .= " AND (r.region_name = ? OR r.authority = ? OR p.region = ?)";
        $params[] = $region;
        $params[] = $region;
        $params[] = $region;
        $scopeKeyParts[] = 'region_' . $region;
    }

    if ($role === 'region_manager') {
        $userStmt = $conn->prepare("SELECT region FROM users WHERE id = ?");
        $userStmt->execute([$userId]);
        $userData = $userStmt->fetch(PDO::FETCH_ASSOC);

        $where .= " AND (r.authority = ? OR p.region = ?)";
        $params[] = $userData['region'];
        $params[] = $userData['region'];
        $scopeKeyParts[] = 'managed_' . $userData['region'];
    } elseif ($role === 'farmer') {
        $where .= " AND p.farmer_id = ?";
        $params[] = $userId;
    }

    $cacheKey = implode('_', $scopeKeyParts);
    $ttl = $year < (int)date('Y') ? null : 600;
    $cached = read_analytics_cache($cacheKey, $ttl);
    if ($cached !== null) {
        echo $cached;
        exit();
    }

    $joins = " FROM plots p
        LEFT JOIN users u ON p.farmer_id = u.id
        LEFT JOIN locations l ON p.location_id = l.id
        LEFT JOIN cooperations c ON l.cooperation_id = c.id
        LEFT JOIN regions r ON c.region_id = r.id
        LEFT JOIN states s ON r.state_id = s.id";

    $countStmt = $conn->prepare("SELECT COUNT(DISTINCT p.id) as total_plots" . $joins . " " . $where);
    $countStmt->execute($params);
    $totalPlots = (int)$countStmt->fetch(PDO::FETCH_ASSOC)['total_plots'];

    $regionalQuery = "SELECT
            COALESCE(r.region_name, p.region, 'Unknown') as region,
            COALESCE(r.authority, p.region, 'Unknown') as authority,
            y.season,
            AVG(y.yield_kg) as avg_yield,
            SUM(y.yield_kg) as total_yield,
            COUNT(DISTINCT p.id) as plot_count
        " . $joins . "
        JOIN yields y ON p.id = y.plot_id
        " . $where . " AND y.year = ?
        GROUP BY COALESCE(r.region_name, p.region, 'Unknown'), COALESCE(r.authority, p.region, 'Unknown'), y.season
        ORDER BY region, y.season";

    $regionalParams = $params;
    $regionalParams[] = $year;
    $regionalStmt = $conn->prepare($regionalQuery);
    $regionalStmt->execute($regionalParams);
    $regionalRows = $regionalStmt->fetchAll(PDO::FETCH_ASSOC);

    $topQuery = "SELECT
            p.id,
            p.plot_lot,
            u.name as farmer_name,
            COALESCE(r.region_name, p.region, 'Unknown') as region_name,
            COALESCE(l.location_name, p.location, 'Unknown') as location_name,
            y1.yield_kg as season1,
            y2.yield_kg as season2,
            ((y2.yield_kg - y1.yield_kg) / y1.yield_kg * 100) as improvement
        " . $joins . "
        JOIN yields y1 ON p.id = y1.plot_id AND y1.year = ? AND y1.season = '1'
        JOIN yields y2 ON p.id = y2.plot_id AND y2.year = ? AND y2.season = '2'
        " . $where . " AND y1.yield_kg > 0
        ORDER BY improvement DESC
        LIMIT 10";

    $topParams = [$year, $year];
    $topParams = array_merge($topParams, $params);
    $topStmt = $conn->prepare($topQuery);
    $topStmt->execute($topParams);
    $topRows = $topStmt->fetchAll(PDO::FETCH_ASSOC);

    $response = [
        "success" => true,
        "year" => $year,
        "total_plots" => $totalPlots,
        "regional" => array_map(function ($row) {
            return [
                "region" => $row["region"],
                "authority" => $row["authority"],
                "season" => $row["season"],
                "avg_yield" => round((float)$row["avg_yield"], 2),
                "total_yield" => round((float)$row["total_yield"], 2),
                "plot_count" => (int)$row["plot_count"]
            ];
        }, $regionalRows),
        "top_plots" => array_map(function ($row) {
            return [
                "id" => (int)$row["id"],
                "plot_lot" => $row["plot_lot"],
                "farmer_name" => $row["farmer_name"],
                "region_name" => $row["region_name"],
                "location_name" => $row["location_name"],
                "season1" => round((float)$row["season1"], 2),
                "season2" => round((float)$row["season2"], 2),
                "improvement" => round((float)$row["improvement"], 1)
            ];
        }, $topRows)
    ];

    $json = json_encode($response);
    write_analytics_cache($cacheKey, $json);
    echo $json;
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>
