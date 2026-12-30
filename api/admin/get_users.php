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

$role = $decoded['role'];

if ($role !== 'admin' && $role !== 'region_manager') {
    http_response_code(403);
    die(json_encode(["error" => "Access denied"]));
}

$page = isset($_GET['page']) ? (int)$_GET['page'] : 1;
$limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 25;
$search = isset($_GET['search']) ? $_GET['search'] : '';
$roleFilter = isset($_GET['role']) ? $_GET['role'] : '';
$summaryOnly = isset($_GET['summary_only']) ? (int)$_GET['summary_only'] : 0;
$dropdownOnly = isset($_GET['dropdown']) ? (int)$_GET['dropdown'] : 0;

if ($page < 1) $page = 1;
if ($limit < 1 || $limit > 100) $limit = 25;
$offset = ($page - 1) * $limit;

try {
    // Check if users table has location_id column
    $checkColumn = $conn->query("SHOW COLUMNS FROM users LIKE 'location_id'");
    $hasLocationId = $checkColumn->rowCount() > 0;

    $baseJoins = "";
    if ($hasLocationId) {
        $baseJoins = " FROM users u
                  LEFT JOIN locations l ON u.location_id = l.id
                  LEFT JOIN cooperations c ON l.cooperation_id = c.id
                  LEFT JOIN regions r ON c.region_id = r.id
                  WHERE 1=1";
    } else {
        $baseJoins = " FROM users u WHERE 1=1";
    }

    $whereClause = "";
    $params = [];

    if (!empty($search)) {
        $whereClause .= " AND (u.name LIKE ? OR u.phone LIKE ?)";
        $params[] = "%$search%";
        $params[] = "%$search%";
    }

    if (!empty($roleFilter)) {
        $whereClause .= " AND u.role = ?";
        $params[] = $roleFilter;
    }

    if ($role === 'region_manager') {
        // Get region manager's region info
        $userQuery = "SELECT u.region, u.location_id,
                  r.id as region_id, r.authority
                  FROM users u
                  LEFT JOIN locations l ON u.location_id = l.id
                  LEFT JOIN cooperations c ON l.cooperation_id = c.id
                  LEFT JOIN regions r ON c.region_id = r.id
                  WHERE u.id = ?";
        $userStmt = $conn->prepare($userQuery);
        $userStmt->execute([$decoded['user_id']]);
        $userData = $userStmt->fetch(PDO::FETCH_ASSOC);

        if ($hasLocationId) {
            $whereClause .= " AND (r.authority = ? OR u.region = ? OR u.id = ?)";
            $params[] = $userData['authority'];
            $params[] = $userData['region'];
            $params[] = $decoded['user_id'];
        } else {
            $whereClause .= " AND (u.region = ? OR u.id = ?)";
            $params[] = $userData['region'];
            $params[] = $decoded['user_id'];
        }
    }

    if ($dropdownOnly) {
        $dropWhere = " WHERE 1=1";
        $dropParams = [];
        if (!empty($roleFilter)) {
            $dropWhere .= " AND role = ?";
            $dropParams[] = $roleFilter;
        }
        $dropStmt = $conn->prepare("SELECT id, name, phone, role FROM users{$dropWhere} ORDER BY name ASC");
        $dropStmt->execute($dropParams);
        echo json_encode(["success" => true, "users" => $dropStmt->fetchAll(PDO::FETCH_ASSOC)]);
        exit();
    }

    if ($summaryOnly) {
        $selectCols = "SELECT u.id, u.name, u.phone, u.role, u.created_at";
        if ($hasLocationId) {
            $selectCols .= ", COALESCE(u.region, r.region_name) as region, COALESCE(u.location, l.location_name) as location";
        } else {
            $selectCols .= ", u.region, u.location";
        }
        
        $mainQuery = $selectCols . $baseJoins . $whereClause;
        $stmt = $conn->prepare($mainQuery);
        $stmt->execute($params);
        $users = $stmt->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(["success" => true, "users" => $users]);
        exit();
    }

    // Count Query
    $countQuery = "SELECT COUNT(DISTINCT u.id) as total" . $baseJoins . $whereClause;
    $countStmt = $conn->prepare($countQuery);
    $countStmt->execute($params);
    $totalCount = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

    // Main Query
    if ($hasLocationId) {
        $selectCols = "SELECT u.id, u.name, u.phone, u.role, u.created_at,
                  COALESCE(u.region, r.region_name) as region,
                  COALESCE(u.location, l.location_name) as location,
                  u.location_id,
                  l.location_name as full_location,
                  c.cooperation_name,
                  r.region_name as full_region,
                  r.authority";
    } else {
        $selectCols = "SELECT u.id, u.name, u.phone, u.role, u.region, u.location, u.created_at";
    }

    $mainQuery = $selectCols . $baseJoins . $whereClause . " ORDER BY u.created_at DESC LIMIT ? OFFSET ?";
    
    // Add limit and offset to params for PDO
    $params[] = $limit;
    $params[] = $offset;

    $stmt = $conn->prepare($mainQuery);
    
    // Bind parameters manually since mixing named/positional or types in execute() array can sometimes cause issues with LIMIT if emulated prepares are off
    foreach ($params as $key => $value) {
        $paramType = PDO::PARAM_STR;
        if (is_int($value)) {
            $paramType = PDO::PARAM_INT;
        }
        $stmt->bindValue($key + 1, $value, $paramType);
    }
    
    $stmt->execute();
    $users = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        "success" => true,
        "users" => $users,
        "totalCount" => (int)$totalCount,
        "currentPage" => $page,
        "totalPages" => ceil($totalCount / $limit)
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>