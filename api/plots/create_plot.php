<?php
// api/plots/create_plot.php - WITH LOGGING
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once '../auth/connection.php';
try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    die(json_encode(["error" => "Connection failed"]));
}

require_once(__DIR__ . '/../logs/log_activity.php');

$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;

if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["error" => "No token provided"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);

if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["error" => "Invalid token"]));
}

// Get user info
$userStmt = $conn->prepare("SELECT name, role FROM users WHERE id = ?");
$userStmt->execute([$decoded['user_id']]);
$user = $userStmt->fetch(PDO::FETCH_ASSOC);

$input = file_get_contents("php://input");
$data = json_decode($input);

if (!$data || !isset($data->plot_lot) || !isset($data->farmer_id) || !isset($data->location_id)) {
    die(json_encode(["error" => "Missing required fields: plot_lot, farmer_id, location_id"]));
}

try {
    $checkStmt = $conn->prepare("SELECT id FROM plots WHERE plot_lot = ?");
    $checkStmt->execute([$data->plot_lot]);

    if ($checkStmt->rowCount() > 0) {
        die(json_encode(["error" => "Plot lot number already exists"]));
    }

    // Get farmer name for logging
    $farmerStmt = $conn->prepare("SELECT name FROM users WHERE id = ?");
    $farmerStmt->execute([$data->farmer_id]);
    $farmer = $farmerStmt->fetch(PDO::FETCH_ASSOC);

    // Get location and region details
    $locStmt = $conn->prepare("
        SELECT l.location_name, r.region_name, r.authority
        FROM locations l
        LEFT JOIN cooperations c ON l.cooperation_id = c.id
        LEFT JOIN regions r ON c.region_id = r.id
        WHERE l.id = ?
    ");
    $locStmt->execute([$data->location_id]);
    $locData = $locStmt->fetch(PDO::FETCH_ASSOC);

    // Fallback or extraction
    $locationName = $locData['location_name'] ?? '';
    // Prefer authority if available (as seen in log_activity), else region_name
    $regionName = $locData['authority'] ?? $locData['region_name'] ?? '';


    $stmt = $conn->prepare("INSERT INTO plots (plot_lot, farmer_id, location_id, region, location) 
                           VALUES (?, ?, ?, ?, ?)");

    $result = $stmt->execute([
        $data->plot_lot,
        $data->farmer_id,
        $data->location_id,
        $regionName,
        $locationName
    ]);

    if ($result) {
        $plot_id = $conn->lastInsertId();

        // Log plot creation
        logActivity(
            $conn,
            $decoded['user_id'],
            $user['name'],
            $user['role'],
            'create_plot',
            "Created plot: {$data->plot_lot} for farmer {$farmer['name']}",
            [
                'plot_id' => $plot_id,
                'plot_lot' => $data->plot_lot,
                'farmer_id' => $data->farmer_id,
                'farmer_name' => $farmer['name'],
                'location_id' => $data->location_id,
                'region_name' => $regionName,
                'location_name' => $locationName
            ]
        );

        echo json_encode([
            "success" => true,
            "message" => "Plot created successfully",
            "plot_id" => $plot_id
        ]);
    } else {
        echo json_encode(["error" => "Failed to create plot"]);
    }

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>