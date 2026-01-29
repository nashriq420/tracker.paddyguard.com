<?php
// api/logs/log_activity.php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once '../auth/connection.php';

// Check if included or running directly
$is_included = get_included_files()[0] != __FILE__;

// Create connection only if not already set and valid
if (!isset($conn) || !($conn instanceof PDO)) {
    // Only attempt to connect if we have the credentials, which should come from connection.php
    // If connection.php was included before this file, variables should be available.
    // If not, we try to include it.

    if (!isset($host) || !isset($username)) {
        $connectionFile = __DIR__ . '/../auth/connection.php';
        if (file_exists($connectionFile)) {
            require_once $connectionFile;
        }
    }

    // Double check if connection is now available from require_once
    if (!isset($conn) || !($conn instanceof PDO)) {
        try {
            // These variables must be set by connection.php
            if (isset($host) && isset($db_name) && isset($username) && isset($password)) {
                $conn = new PDO("mysql:host=$host;dbname=$db_name;charset=utf8", $username, $password);
                $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            } else {
                // If we are here, it means we couldn't establish a connection and credentials are missing.
                // If this is an API call, we should return JSON error.
                if (!$is_included) {
                    die(json_encode(["error" => "Database configuration missing"]));
                }
            }
        } catch (PDOException $e) {
            if (!$is_included) {
                die(json_encode(["error" => "Connection failed"]));
            } else {
                // If included, we probably shouldn't kill the script unless necessary, 
                // but typically login.php needs the db. 
                // Let's assume the caller handles db if they included this file but didn't provide $conn.
            }
        }
    }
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
function logActivity($conn, $user_id, $user_name, $user_role, $activity_type, $description, $options = [])
{
    // Get IP address
    $ip_address = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? 'unknown';

    // Get user agent
    $user_agent = $_SERVER['HTTP_USER_AGENT'] ?? 'unknown';

    // Prepare additional data
    // We merge specifically typed keys (for consistency) with all other passed options
    // This ensures we capture 'location_name', 'plot_lot', etc., which were previously excluded
    $additional_data = array_merge([
        'entity_type' => null,
        'entity_id' => null,
        'entity_name' => null,
        'old_value' => null,
        'new_value' => null,
        'location_id' => null,
        'region_name' => null,
        'location_name' => null
    ], $options);

    // Filter out nulls to keep JSON clean
    $additional_data = array_filter($additional_data, function ($v) {
        return !is_null($v);
    });

    $stmt = $conn->prepare("
            INSERT INTO activity_logs (
                user_id, user_name, user_role, activity_type, action_type,
                activity_description, additional_data, ip_address, user_agent,
                request_method, endpoint
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");

    $stmt->execute([
        $user_id,
        $user_name,
        $user_role,
        $activity_type,
        $activity_type, // Mapping activity_type to action_type as well since it's required
        $description,
        json_encode($additional_data),
        $ip_address,
        $user_agent,
        $_SERVER['REQUEST_METHOD'] ?? 'UNKNOWN',
        $_SERVER['REQUEST_URI'] ?? 'unknown'
    ]);

    return true;
}

/**
 * Log critical event
 */
function logCriticalEvent($conn, $activity_type, $description, $user_id, $severity = 'high')
{
    // Get user details if missing (helper within helper)
    $stmt = $conn->prepare("SELECT name, role FROM users WHERE id = ?");
    $stmt->execute([$user_id]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    return logActivity(
        $conn,
        $user_id,
        $user['name'] ?? 'Unknown',
        $user['role'] ?? 'system',
        $activity_type,
        $description,
        ['severity' => $severity]
    );
}

// If called directly via POST (for manual logging)
if (basename($_SERVER['PHP_SELF']) == 'log_activity.php' && $_SERVER['REQUEST_METHOD'] === 'POST') {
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

    // Prepare options
    $options = (array) $input;
    unset($options['activity_type']);
    unset($options['description']);

    try {
        $result = logActivity(
            $conn,
            $decoded['user_id'],
            $user['name'] ?? 'Unknown',
            $user['role'] ?? 'Unknown',
            $input->activity_type,
            $input->description,
            $options
        );

        if ($result === true) {
            echo json_encode(["success" => true, "message" => "Activity logged"]);
        } else {
            // $result might be false or an error string if I change logActivity to return string on error
            // For now, let's assume logActivity catches and returns false, so we can't see the error unless we change logActivity too.
            // I will update logActivity to return the error message on failure if possible or throw exception.
            // But logActivity is defined above. I need to change IT to return details.
            http_response_code(500);
            echo json_encode(["error" => "Failed to log activity - Check error log"]);
        }
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(["error" => $e->getMessage()]);
    }
}
?>