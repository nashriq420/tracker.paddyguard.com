<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: https://tracker.paddyguard.com');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once '../auth/connection.php';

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
$role = $decoded['role'];

try {
    // Create activity_logs table if it doesn't exist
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
    
    // Get farmer's activity logs
    if ($role === 'farmer') {
        $query = "SELECT al.*, p.plot_lot 
                  FROM activity_logs al
                  LEFT JOIN plots p ON al.plot_id = p.id
                  WHERE al.user_id = ?
                  ORDER BY al.created_at DESC
                  LIMIT 50";
        
        $stmt = $conn->prepare($query);
        $stmt->execute([$user_id]);
    } else {
        // For admin/region manager, show all logs
        $query = "SELECT al.*, p.plot_lot, u.name as user_name 
                  FROM activity_logs al
                  LEFT JOIN plots p ON al.plot_id = p.id
                  LEFT JOIN users u ON al.user_id = u.id
                  ORDER BY al.created_at DESC
                  LIMIT 100";
        
        $stmt = $conn->prepare($query);
        $stmt->execute();
    }
    
    $logs = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    echo json_encode([
        "success" => true,
        "logs" => $logs
    ]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>