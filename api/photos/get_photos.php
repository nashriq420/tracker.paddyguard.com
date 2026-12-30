<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once __DIR__ . '/../auth/connection.php';

$decoded = verifyToken();
$user_id = $decoded['user_id'];
$role = $decoded['role'];

// Optional server-side pagination (backwards-compatible when omitted)
$paginate = isset($_GET['page']) || isset($_GET['limit']);
$page = isset($_GET['page']) ? max(1, (int)$_GET['page']) : 1;
$limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 50;
if ($limit < 1 || $limit > 200) $limit = 50;
$offset = ($page - 1) * $limit;

try {
    $fromClause = " FROM photos p";
    $whereClause = "";
    $params = [];

    if ($role === 'farmer') {
        $whereClause = " WHERE p.farmer_id = ?";
        $params[] = $user_id;
    } elseif ($role === 'region_manager') {
        $regionStmt = $conn->prepare("SELECT region FROM users WHERE id = ?");
        $regionStmt->execute([$user_id]);
        $regionData = $regionStmt->fetch(PDO::FETCH_ASSOC);

        $fromClause .= " INNER JOIN plots pl ON p.plot_id = pl.id";
        $whereClause = " WHERE pl.region = ?";
        $params[] = $regionData['region'] ?? '';
    }

    $totalCount = null;
    if ($paginate) {
        $countStmt = $conn->prepare("SELECT COUNT(*)" . $fromClause . $whereClause);
        $countStmt->execute($params);
        $totalCount = (int)$countStmt->fetchColumn();
    }

    $query = "SELECT p.id, p.plot_id, p.farmer_id, p.filename, p.filepath,
              p.latitude, p.longitude, p.uploaded_at"
              . $fromClause . $whereClause . " ORDER BY p.uploaded_at DESC";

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
    $photos = $stmt->fetchAll(PDO::FETCH_ASSOC);

    foreach ($photos as &$photo) {
        $photo['filepath'] = str_replace('../../uploads/', '/uploads/', $photo['filepath']);
    }

    $response = [
        "success" => true,
        "photos" => $photos
    ];

    if ($paginate) {
        $response["totalCount"] = $totalCount;
        $response["currentPage"] = $page;
        $response["totalPages"] = (int)ceil($totalCount / $limit);
    }

    echo json_encode($response);
} catch (PDOException $e) {
    error_log("Photo list database error: " . $e->getMessage());
    http_response_code(500);
    echo json_encode(["error" => "Failed to load photos"]);
}
?>
