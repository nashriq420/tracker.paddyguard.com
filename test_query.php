<?php
$_SERVER['REQUEST_METHOD'] = 'GET';
$_GET['limit'] = 25;
$_GET['page'] = 1;

// We need to bypass verifyToken(). Let's just include the logic directly.
require_once 'api/auth/connection.php';
$limit = 25;
$offset = 0;
$page = 1;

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
echo "Count: " . count($plots) . "\n";
