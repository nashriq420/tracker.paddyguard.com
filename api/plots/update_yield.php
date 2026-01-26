<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

// Database connection
require_once '../auth/connection.php';

// Activity logging
require_once '../logs/log_activity.php';

// Verify token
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

$user_id = $decoded['user_id'];

// Get input
$input = file_get_contents("php://input");
$data = json_decode($input);

if (!$data || !isset($data->plot_id) || !isset($data->year) || !isset($data->season) || !isset($data->yield_kg)) {
    die(json_encode(["error" => "Missing required fields: plot_id, year, season, yield_kg"]));
}

try {
    // Get plot information
    $plotStmt = $conn->prepare("SELECT plot_lot, region, location FROM plots WHERE id = ?");
    $plotStmt->execute([$data->plot_id]);
    $plot = $plotStmt->fetch(PDO::FETCH_ASSOC);

    if (!$plot) {
        die(json_encode(["error" => "Plot not found"]));
    }

    // Insert or update yield
    $query = "INSERT INTO yields (plot_id, year, season, yield_kg, notes) 
              VALUES (?, ?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE 
              yield_kg = VALUES(yield_kg), 
              notes = VALUES(notes)";

    $stmt = $conn->prepare($query);

    $notes = isset($data->notes) ? $data->notes : null;

    $result = $stmt->execute([
        $data->plot_id,
        $data->year,
        $data->season,
        $data->yield_kg,
        $notes
    ]);

    if ($result) {
        // Log activity
        $description = "Updated yield for plot " . $plot['plot_lot'] .
            " - Year " . $data->year .
            " Season " . $data->season .
            ": " . $data->yield_kg . " kg";

        // Fetch user details for logging
        $userStmt = $conn->prepare("SELECT name, role FROM users WHERE id = ?");
        $userStmt->execute([$user_id]);
        $user = $userStmt->fetch(PDO::FETCH_ASSOC);

        logActivity(
            $conn,
            $user_id,
            $user['name'] ?? 'Unknown',
            $user['role'] ?? 'farmer',
            'Yield Updated',
            $description,
            [
                'entity_type' => 'plot',
                'entity_id' => $data->plot_id,
                'region_name' => $plot['region'],
                'location_name' => $plot['location']
            ]
        );

        echo json_encode([
            "success" => true,
            "message" => "Yield updated successfully"
        ]);
    } else {
        echo json_encode(["error" => "Failed to update yield"]);
    }

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>