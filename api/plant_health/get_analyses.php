<?php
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
require_once(__DIR__ . '/../config/database.php');

$decoded = verifyToken();
if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["success" => false, "error" => "Invalid token"]));
}

$user_id = $decoded['user_id'];
$role = $decoded['role'];

// Optional server-side pagination (backwards-compatible when omitted)
$paginate = isset($_GET['page']) || isset($_GET['limit']);
$page = isset($_GET['page']) ? max(1, (int)$_GET['page']) : 1;
$limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 50;
if ($limit < 1 || $limit > 200) $limit = 50;
$offset = ($page - 1) * $limit;

try {
    $tableCheck = $conn->query("SHOW TABLES LIKE 'plant_health_analyses'");
    if ($tableCheck->rowCount() === 0) {
        die(json_encode([
            "success" => false,
            "error" => "Table plant_health_analyses does not exist. Please run the schema SQL first.",
            "analyses" => []
        ]));
    }

    $fromClause = " FROM plant_health_analyses pha
              LEFT JOIN plots p ON pha.plot_id = p.id
              LEFT JOIN users u ON pha.farmer_id = u.id
              LEFT JOIN locations l ON p.location_id = l.id
              LEFT JOIN cooperations c ON l.cooperation_id = c.id
              LEFT JOIN regions r ON c.region_id = r.id";

    $whereClause = "";
    $params = [];

    if ($role === 'farmer') {
        $whereClause = " WHERE pha.farmer_id = ?";
        $params[] = $user_id;
    } elseif ($role === 'region_manager') {
        $userStmt = $conn->prepare("SELECT region FROM users WHERE id = ?");
        $userStmt->execute([$user_id]);
        $userData = $userStmt->fetch(PDO::FETCH_ASSOC);

        $whereClause = " WHERE (r.authority = ? OR p.region = ?)";
        $params[] = $userData['region'] ?? '';
        $params[] = $userData['region'] ?? '';
    }

    $totalCount = null;
    if ($paginate) {
        $countStmt = $conn->prepare("SELECT COUNT(*)" . $fromClause . $whereClause);
        $countStmt->execute($params);
        $totalCount = (int)$countStmt->fetchColumn();
    }

    $query = "SELECT
              pha.id,
              pha.plot_id,
              pha.farmer_id,
              pha.image_path,
              pha.health_status,
              pha.analysis_result,
              pha.urgency_level,
              pha.analyzed_at,
              p.plot_lot,
              u.name as farmer_name,
              u.phone as farmer_phone,
              COALESCE(l.location_name, p.location, 'Unknown') as location,
              COALESCE(r.region_name, p.region, 'Unknown') as region"
              . $fromClause . $whereClause . " ORDER BY pha.analyzed_at DESC";

    if ($paginate) {
        $query .= " LIMIT ? OFFSET ?";
    }

    $stmt = $conn->prepare($query);
    $idx = 1;
    foreach ($params as $param) {
        $stmt->bindValue($idx++, $param);
    }
    if ($paginate) {
        $stmt->bindValue($idx++, $limit, PDO::PARAM_INT);
        $stmt->bindValue($idx, $offset, PDO::PARAM_INT);
    }

    $stmt->execute();
    $analyses = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $response = [
        "success" => true,
        "analyses" => $analyses,
        "count" => $paginate ? $totalCount : count($analyses),
        "role" => $role
    ];

    if ($paginate) {
        $response["totalCount"] = $totalCount;
        $response["currentPage"] = $page;
        $response["totalPages"] = (int)ceil($totalCount / $limit);
    }

    echo json_encode($response);
} catch (PDOException $e) {
    error_log("Plant health analyses database error: " . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "error" => "Failed to load plant health analyses",
        "analyses" => []
    ]);
}
?>
