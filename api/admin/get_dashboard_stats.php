<?php
ini_set('display_errors', 0);
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once __DIR__ . '/../auth/connection.php';

if (!isset($conn)) {
    http_response_code(500);
    die(json_encode(["success" => false, "error" => "Database connection failed"]));
}

$decoded = verifyToken();
if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["success" => false, "error" => "Invalid token"]));
}

$role = $decoded['role'];
if ($role !== 'admin') {
    http_response_code(403);
    die(json_encode(["success" => false, "error" => "Access denied"]));
}

$year = isset($_GET['year']) ? max(2019, min(2026, (int)$_GET['year'])) : (int)date('Y');

try {
    // 1. User counts in a single table scan
    $userStmt = $conn->query("
        SELECT
            COUNT(*) AS total_users,
            SUM(CASE WHEN role = 'region_manager' THEN 1 ELSE 0 END) AS total_managers,
            SUM(CASE WHEN role = 'farmer' THEN 1 ELSE 0 END) AS total_farmers
        FROM users
    ");
    $userCounts = $userStmt->fetch(PDO::FETCH_ASSOC);

    // 2. Total plots count
    $plotCount = (int)$conn->query("SELECT COUNT(*) FROM plots")->fetchColumn();

    // 3. Total photos count
    $photoCount = 0;
    try {
        $photoCount = (int)$conn->query("SELECT COUNT(*) FROM photos")->fetchColumn();
    } catch (PDOException $e) {
        $photoCount = 0;
    }

    // 4. Lightweight quality score & pending alerts count
    $pendingAlerts = 0;
    $qualityScore = 100;
    try {
        $qualityStmt = $conn->prepare("
            SELECT
                COUNT(DISTINCT CASE WHEN y.id IS NOT NULL THEN p.id END) AS plots_with_data,
                COUNT(DISTINCT CASE WHEN y.id IS NOT NULL AND va.id IS NULL THEN p.id END) AS valid_entries,
                COUNT(DISTINCT va.id) AS pending_alerts
            FROM plots p
            LEFT JOIN yields y ON p.id = y.plot_id AND y.year = ?
            LEFT JOIN validation_alerts va ON p.id = va.plot_id AND va.year = ? AND va.status = 'pending'
        ");
        $qualityStmt->execute([$year, $year]);
        $q = $qualityStmt->fetch(PDO::FETCH_ASSOC);

        $plotsWithData = (int)($q['plots_with_data'] ?? 0);
        $validEntries = (int)($q['valid_entries'] ?? 0);
        $pendingAlerts = (int)($q['pending_alerts'] ?? 0);
        $qualityScore = $plotsWithData > 0
            ? round(($validEntries / $plotsWithData) * 100, 1)
            : 100;
    } catch (PDOException $e) {
        // validation_alerts table may not exist yet
        $pendingAlerts = 0;
        $qualityScore = 100;
    }

    echo json_encode([
        "success" => true,
        "stats" => [
            "total_users" => (int)($userCounts['total_users'] ?? 0),
            "total_managers" => (int)($userCounts['total_managers'] ?? 0),
            "total_farmers" => (int)($userCounts['total_farmers'] ?? 0),
            "total_plots" => $plotCount,
            "total_photos" => $photoCount,
            "pending_alerts" => $pendingAlerts,
            "quality_score" => $qualityScore,
            "year" => $year
        ]
    ]);
} catch (PDOException $e) {
    error_log("Dashboard stats error: " . $e->getMessage());
    http_response_code(500);
    echo json_encode(["success" => false, "error" => "Failed to load dashboard stats"]);
}
?>
