<?php
// api/plots/delete_plot.php - WITH LOGGING (updated version)
// Replace the existing delete_plot.php with this version

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: https://tracker.paddyguard.com');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

$host = "localhost";
$db_name = "paddygua_tracker";
$username = "paddygua_tracker_user";
$password = "~HYGPSd_OS,2kzQ]";

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch(PDOException $e) {
    die(json_encode(["success" => false, "error" => "Connection failed"]));
}

require_once(__DIR__ . '/../logs/log_activity.php');

$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;

if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["success" => false, "error" => "No token provided"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);

if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["success" => false, "error" => "Invalid token"]));
}

$role = $decoded['role'];

if ($role !== 'admin' && $role !== 'region_manager') {
    http_response_code(403);
    die(json_encode(["success" => false, "error" => "Access denied"]));
}

// Get user info
$userStmt = $conn->prepare("SELECT name, role FROM users WHERE id = ?");
$userStmt->execute([$decoded['user_id']]);
$user = $userStmt->fetch(PDO::FETCH_ASSOC);

$input = file_get_contents("php://input");
$data = json_decode($input);

if (!$data || !isset($data->plot_id)) {
    http_response_code(400);
    die(json_encode(["success" => false, "error" => "Plot ID required"]));
}

try {
    // Get plot info before deletion
    $plotStmt = $conn->prepare("
        SELECT p.plot_lot, u.name as farmer_name, 
               COUNT(DISTINCT y.id) as yield_count,
               COUNT(DISTINCT ph.id) as photo_count
        FROM plots p
        LEFT JOIN users u ON p.farmer_id = u.id
        LEFT JOIN yields y ON p.id = y.plot_id
        LEFT JOIN photos ph ON p.id = ph.plot_id
        WHERE p.id = ?
        GROUP BY p.id
    ");
    $plotStmt->execute([$data->plot_id]);
    $plotInfo = $plotStmt->fetch(PDO::FETCH_ASSOC);
    
    if (!$plotInfo) {
        http_response_code(404);
        die(json_encode(["success" => false, "error" => "Plot not found"]));
    }
    
    // Delete related yields
    $deleteYields = $conn->prepare("DELETE FROM yields WHERE plot_id = ?");
    $deleteYields->execute([$data->plot_id]);
    
    // Delete related photos
    $deletePhotos = $conn->prepare("DELETE FROM photos WHERE plot_id = ?");
    $deletePhotos->execute([$data->plot_id]);
    
    // Delete the plot
    $deletePlot = $conn->prepare("DELETE FROM plots WHERE id = ?");
    $result = $deletePlot->execute([$data->plot_id]);
    
    if ($result) {
        // Log critical deletion
        logCriticalEvent(
            $conn,
            'plot_deleted',
            "Plot deleted: {$plotInfo['plot_lot']} (Farmer: {$plotInfo['farmer_name']})",
            $decoded['user_id'],
            'medium'
        );
        
        // Log activity
        logActivity(
            $conn,
            $decoded['user_id'],
            $user['name'],
            $user['role'],
            'delete_plot',
            "Deleted plot: {$plotInfo['plot_lot']}",
            [
                'plot_id' => $data->plot_id,
                'plot_lot' => $plotInfo['plot_lot'],
                'farmer_name' => $plotInfo['farmer_name'],
                'yields_deleted' => $plotInfo['yield_count'],
                'photos_deleted' => $plotInfo['photo_count']
            ]
        );
        
        echo json_encode([
            "success" => true,
            "message" => "Plot deleted successfully"
        ]);
    } else {
        http_response_code(500);
        echo json_encode([
            "success" => false,
            "error" => "Failed to delete plot"
        ]);
    }
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode([
        "success" => false,
        "error" => "Database error: " . $e->getMessage()
    ]);
}
?>