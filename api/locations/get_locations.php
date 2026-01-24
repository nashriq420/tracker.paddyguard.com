<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

$host = "localhost";
$db_name = "paddygua_tracker";
$username = "root";
$password = "";

try {
    $conn = new PDO(
        "mysql:host=$host;dbname=$db_name;charset=utf8mb4",
        $username,
        $password,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database connection failed"]);
    exit;
}

try {
    $stateId = $_GET['state_id'] ?? null;
    $regionId = $_GET['region_id'] ?? null;
    $cooperationId = $_GET['cooperation_id'] ?? null;

    $sql = "
        SELECT
            l.id,
            l.location_name,

            s.id AS state_id,
            s.state_name,

            r.id AS region_id,
            r.region_name,
            r.authority,

            c.id AS cooperation_id,
            c.cooperation_name
        FROM locations l
        JOIN cooperations c ON l.cooperation_id = c.id
        JOIN regions r ON c.region_id = r.id
        JOIN states s ON r.state_id = s.id
        WHERE l.is_active = 1
    ";

    $params = [];

    if ($stateId) {
        $sql .= " AND s.id = ?";
        $params[] = $stateId;
    }

    if ($regionId) {
        $sql .= " AND r.id = ?";
        $params[] = $regionId;
    }

    if ($cooperationId) {
        $sql .= " AND c.id = ?";
        $params[] = $cooperationId;
    }

    $sql .= "
        ORDER BY
            s.state_name,
            r.region_name,
            c.cooperation_name,
            l.location_name
    ";

    $stmt = $conn->prepare($sql);
    $stmt->execute($params);

    $locations = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        "success" => true,
        "locations" => $locations
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => $e->getMessage()]);
}
