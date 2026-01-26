<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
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
    // Fetch logs using the new schema
    // We select 'activity_description' and alias it to 'description' for frontend compatibility

    if ($role === 'farmer') {
        $stmt = $conn->prepare("
            SELECT 
                id,
                user_id,
                activity_type,
                activity_description as description,
                created_at,
                additional_data
            FROM activity_logs 
            WHERE user_id = ?
            ORDER BY created_at DESC 
            LIMIT 50
        ");
        $stmt->execute([$user_id]);
    } else {
        // Admin/Manager sees all (or limit to region logic if needed, but keeping simple for now)
        $stmt = $conn->prepare("
            SELECT 
                id,
                user_id,
                user_name,
                activity_type,
                activity_description as description,
                created_at,
                additional_data
            FROM activity_logs 
            ORDER BY created_at DESC 
            LIMIT 100
        ");
        $stmt->execute();
    }

    $rawLogs = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Process logs to extract 'plot_lot' from additional_data JSON for the frontend
    $logs = array_map(function ($log) {
        $data = [];
        if (!empty($log['additional_data'])) {
            $data = json_decode($log['additional_data'], true);
            if (!is_array($data))
                $data = [];
        }

        // Attempt to find plot_lot in the JSON data
        $log['plot_lot'] = $data['plot_lot'] ?? null;

        // Maintain plot_id if frontend needs it for filtering (extracted from entity_id if type is plot)
        if (isset($data['entity_type']) && $data['entity_type'] === 'plot') {
            $log['plot_id'] = $data['entity_id'];
        } elseif (isset($data['plot_id'])) {
            $log['plot_id'] = $data['plot_id'];
        }

        return $log;
    }, $rawLogs);

    echo json_encode([
        "success" => true,
        "logs" => $logs
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>