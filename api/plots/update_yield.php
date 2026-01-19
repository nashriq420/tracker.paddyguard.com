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

// Activity logging function
function logActivity($conn, $user_id, $plot_id, $activity_type, $description = null) {
    try {
        $conn->exec("
            CREATE TABLE IF NOT EXISTS activity_logs (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                plot_id INT,
                activity_type VARCHAR(100) NOT NULL,
                description TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE,
                INDEX idx_user_created (user_id, created_at DESC),
                INDEX idx_plot (plot_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");
        
        $stmt = $conn->prepare("
            INSERT INTO activity_logs (user_id, plot_id, activity_type, description)
            VALUES (?, ?, ?, ?)
        ");
        
        $stmt->execute([$user_id, $plot_id, $activity_type, $description]);
        
        return true;
    } catch(PDOException $e) {
        error_log("Failed to log activity: " . $e->getMessage());
        return false;
    }
}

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
    $plotStmt = $conn->prepare("SELECT plot_lot FROM plots WHERE id = ?");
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
        
        logActivity($conn, $user_id, $data->plot_id, 'Yield Updated', $description);
        
        echo json_encode([
            "success" => true, 
            "message" => "Yield updated successfully"
        ]);
    } else {
        echo json_encode(["error" => "Failed to update yield"]);
    }
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>