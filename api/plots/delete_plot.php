<?php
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

// Verify token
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

// Only admin and region_manager can delete plots
if ($role !== 'admin' && $role !== 'region_manager') {
    http_response_code(403);
    die(json_encode(["success" => false, "error" => "Access denied"]));
}

// Get input
$input = file_get_contents("php://input");
$data = json_decode($input);

if (!$data || !isset($data->plot_id)) {
    http_response_code(400);
    die(json_encode(["success" => false, "error" => "Plot ID required"]));
}

try {
    // First, check if plot exists
    $checkStmt = $conn->prepare("SELECT id FROM plots WHERE id = ?");
    $checkStmt->execute([$data->plot_id]);
    
    if ($checkStmt->rowCount() === 0) {
        http_response_code(404);
        die(json_encode(["success" => false, "error" => "Plot not found"]));
    }
    
    // Delete related yields first (if not using CASCADE)
    $deleteYields = $conn->prepare("DELETE FROM yields WHERE plot_id = ?");
    $deleteYields->execute([$data->plot_id]);
    
    // Delete related photos
    $deletePhotos = $conn->prepare("DELETE FROM photos WHERE plot_id = ?");
    $deletePhotos->execute([$data->plot_id]);
    
    // Delete the plot
    $deletePlot = $conn->prepare("DELETE FROM plots WHERE id = ?");
    $result = $deletePlot->execute([$data->plot_id]);
    
    if ($result) {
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