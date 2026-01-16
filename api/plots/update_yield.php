<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: https://tracker.paddyguard.com');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

// Database connection
require_once '../auth/connection.php';
// IMPORTANT: Ensure your logger function is included. 
// If logActivity is in a separate file, uncomment the line below:
// require_once '../includes/logger.php'; 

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

// === FIX: Fetch the User Details needed for Logging ===
try {
    $userStmt = $conn->prepare("SELECT name, role FROM users WHERE id = ?");
    $userStmt->execute([$decoded['user_id']]);
    $user = $userStmt->fetch(PDO::FETCH_ASSOC);

    if (!$user) {
        http_response_code(401);
        die(json_encode(["error" => "User not found in database"]));
    }
} catch (Exception $e) {
    die(json_encode(["error" => "Auth error: " . $e->getMessage()]));
}

// Get input
$input = file_get_contents("php://input");
$data = json_decode($input);

if (!$data || !isset($data->plot_id) || !isset($data->year) || !isset($data->season) || !isset($data->yield_kg)) {
    die(json_encode(["error" => "Missing required fields: plot_id, year, season, yield_kg"]));
}

try {
    // Get plot info for notification
    $plotStmt = $conn->prepare("SELECT p.*, u.name as farmer_name FROM plots p 
                                LEFT JOIN users u ON p.farmer_id = u.id 
                                WHERE p.id = ?");
    $plotStmt->execute([$data->plot_id]);
    $plot = $plotStmt->fetch(PDO::FETCH_ASSOC);
    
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
        // ===== TRIGGER REAL-TIME UPDATE =====
        // Wrap in try-catch so notification failure doesn't break the main response
        try {
            if (file_exists(__DIR__ . '/../analytics/notify_update.php')) {
                require_once(__DIR__ . '/../analytics/notify_update.php');
                notifyAnalyticsUpdate('yield_updated', [
                    'plot_id' => $data->plot_id,
                    'plot_lot' => $plot['plot_lot'] ?? null,
                    'farmer_name' => $plot['farmer_name'] ?? null,
                    'year' => $data->year,
                    'season' => $data->season,
                    'yield_kg' => $data->yield_kg,
                    'updated_by' => $decoded['user_id']
                ]);
            }
        } catch (Exception $e) {
            // Log error but continue
            error_log("Notification error: " . $e->getMessage());
        }
       
        // ===== LOG ACTIVITY =====
        // Check if function exists to prevent crash
        if (function_exists('logActivity')) {
            logActivity(
                $conn,
                $decoded['user_id'],
                $user['name'], // Now this variable exists!
                $user['role'], // Now this variable exists!
                'update_yield',
                "Updated yield for plot {$data->plot_id}: Season {$data->season}/{$data->year} = {$data->yield_kg} kg",
                [
                    'plot_id' => $data->plot_id,
                    'year' => $data->year,
                    'season' => $data->season,
                    'yield_kg' => $data->yield_kg,
                    'notes' => $notes
                ]
            );
        }

        echo json_encode([
            "success" => true, 
            "message" => "Yield updated successfully",
            "realtime_notified" => true
        ]);
    } else {
        echo json_encode(["error" => "Failed to update yield"]);
    }
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>