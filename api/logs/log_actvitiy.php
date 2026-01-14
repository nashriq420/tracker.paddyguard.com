<?php
// api/logs/log_activity.php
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
    die(json_encode(["error" => "Connection failed"]));
}

/**
 * Log user activity to database
 * 
 * @param PDO $conn Database connection
 * @param int $user_id User ID
 * @param string $user_name User name
 * @param string $user_role User role
 * @param string $activity_type Type of activity
 * @param string $description Activity description
 * @param array $options Additional options (entity_type, entity_id, old_value, new_value, etc.)
 */
function logActivity($conn, $user_id, $user_name, $user_role, $activity_type, $description, $options = []) {
    try {
        // Get IP address
        $ip_address = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? 'unknown';
        
        // Get user agent
        $user_agent = $_SERVER['HTTP_USER_AGENT'] ?? 'unknown';
        
        // Get user's location/region if available
        $location_id = $options['location_id'] ?? null;
        $region_name = $options['region_name'] ?? null;
        
        // If not provided, try to get from user record
        if (!$location_id || !$region_name) {
            $userStmt = $conn->prepare("
                SELECT u.location_id, 
                       COALESCE(r.authority, u.region) as region_name
                FROM users u
                LEFT JOIN locations l ON u.location_id = l.id
                LEFT JOIN cooperations c ON l.cooperation_id = c.id
                LEFT JOIN regions r ON c.region_id = r.id
                WHERE u.id = ?
            ");
            $userStmt->execute([$user_id]);
            $userData = $userStmt->fetch(PDO::FETCH_ASSOC);
            
            if ($userData) {
                $location_id = $location_id ?? $userData['location_id'];
                $region_name = $region_name ?? $userData['region_name'];
            }
        }
        
        $stmt = $conn->prepare("
            INSERT INTO activity_logs (
                user_id, user_name, user_role, activity_type, 
                activity_description, entity_type, entity_id, entity_name,
                old_value, new_value, ip_address, user_agent,
                location_id, region_name
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        
        $stmt->execute([
            $user_id,
            $user_name,
            $user_role,
            $activity_type,
            $description,
            $options['entity_type'] ?? null,
            $options['entity_id'] ?? null,
            $options['entity_name'] ?? null,
            isset($options['old_value']) ? json_encode($options['old_value']) : null,
            isset($options['new_value']) ? json_encode($options['new_value']) : null,
            $ip_address,
            $user_agent,
            $location_id,
            $region_name
        ]);
        
        return true;
    } catch(PDOException $e) {
        error_log("Activity logging error: " . $e->getMessage());
        return false;
    }
}

// If called directly via POST (for manual logging)
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;
    
    if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
        http_response_code(401);
        die(json_encode(["error" => "No token"]));
    }
    
    $token = $matches[1];
    $decoded = json_decode(base64_decode($token), true);
    
    if (!$decoded) {
        http_response_code(401);
        die(json_encode(["error" => "Invalid token"]));
    }
    
    $input = json_decode(file_get_contents("php://input"));
    
    if (!$input || !isset($input->activity_type) || !isset($input->description)) {
        die(json_encode(["error" => "activity_type and description required"]));
    }
    
    // Get user details
    $userStmt = $conn->prepare("SELECT name, role FROM users WHERE id = ?");
    $userStmt->execute([$decoded['user_id']]);
    $user = $userStmt->fetch(PDO::FETCH_ASSOC);
    
    $options = [
        'entity_type' => $input->entity_type ?? null,
        'entity_id' => $input->entity_id ?? null,
        'entity_name' => $input->entity_name ?? null,
        'old_value' => $input->old_value ?? null,
        'new_value' => $input->new_value ?? null,
        'location_id' => $input->location_id ?? null,
        'region_name' => $input->region_name ?? null
    ];
    
    $result = logActivity(
        $conn,
        $decoded['user_id'],
        $user['name'],
        $user['role'],
        $input->activity_type,
        $input->description,
        $options
    );
    
    if ($result) {
        echo json_encode(["success" => true, "message" => "Activity logged"]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => "Failed to log activity"]);
    }
}
?>