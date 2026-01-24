<?php
// api/admin/create_user.php - WITH LOGGING & REGION FIX
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once '../auth/connection.php';
require_once(__DIR__ . '/../logs/log_activity.php');

// ... (Token validation code remains the same) ...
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

if ($role !== 'admin' && $role !== 'region_manager') {
    http_response_code(403);
    die(json_encode(["error" => "Access denied"]));
}

// Get creator's info
$creatorStmt = $conn->prepare("SELECT name, role FROM users WHERE id = ?");
$creatorStmt->execute([$user_id]);
$creator = $creatorStmt->fetch(PDO::FETCH_ASSOC);

$input = file_get_contents("php://input");
$data = json_decode($input);

if (!$data || !isset($data->name) || !isset($data->phone) || !isset($data->password) || !isset($data->role)) {
    die(json_encode(["error" => "Missing required fields: name, phone, password, role"]));
}

// If region manager, validate they can only create users in their region
if ($role === 'region_manager' && isset($data->location_id)) {
    // Get the region manager's region
    $rmQuery = "SELECT r.id as region_id, r.authority
                FROM users u
                LEFT JOIN locations l ON u.location_id = l.id
                LEFT JOIN cooperations c ON l.cooperation_id = c.id
                LEFT JOIN regions r ON c.region_id = r.id
                WHERE u.id = ?";
    $rmStmt = $conn->prepare($rmQuery);
    $rmStmt->execute([$user_id]);
    $rmData = $rmStmt->fetch(PDO::FETCH_ASSOC);

    // Get the target location's region
    $locQuery = "SELECT r.id as region_id, r.authority
                 FROM locations l
                 JOIN cooperations c ON l.cooperation_id = c.id
                 JOIN regions r ON c.region_id = r.id
                 WHERE l.id = ?";
    $locStmt = $conn->prepare($locQuery);
    $locStmt->execute([$data->location_id]);
    $locData = $locStmt->fetch(PDO::FETCH_ASSOC);

    // Validate same region
    if (!$locData || $locData['region_id'] != $rmData['region_id']) {
        http_response_code(403);
        die(json_encode(["error" => "You can only create users within your region (" . $rmData['authority'] . ")"]));
    }
}

$hashed_password = password_hash($data->password, PASSWORD_BCRYPT);
$location_id = isset($data->location_id) ? $data->location_id : null;

// --- FIX START: Fetch Region and Location Names ---
$region_name_str = null;
$location_name_str = null;

if ($location_id) {
    try {
        // Join tables to get the text names from the location_id
        $locQuery = $conn->prepare("
            SELECT l.location_name, r.authority as region_name 
            FROM locations l
            JOIN cooperations c ON l.cooperation_id = c.id
            JOIN regions r ON c.region_id = r.id
            WHERE l.id = ?
        ");
        $locQuery->execute([$location_id]);
        $locResult = $locQuery->fetch(PDO::FETCH_ASSOC);

        if ($locResult) {
            $region_name_str = $locResult['region_name']; // e.g., 'PPK Kuantan'
            $location_name_str = $locResult['location_name']; // e.g., 'Kuantan'
        }
    } catch (PDOException $e) {
        // Handle error silently or log it
    }
}
// --- FIX END ---

try {
    $checkStmt = $conn->prepare("SELECT id FROM users WHERE phone = ?");
    $checkStmt->execute([$data->phone]);

    if ($checkStmt->rowCount() > 0) {
        die(json_encode(["error" => "Phone number already exists"]));
    }

    // Updated INSERT to include region and location strings
    $stmt = $conn->prepare("INSERT INTO users (name, phone, password, role, region, location, location_id, created_by) 
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?)");

    $result = $stmt->execute([
        $data->name,
        $data->phone,
        $hashed_password,
        $data->role,
        $region_name_str,   // Insert the text name
        $location_name_str, // Insert the text name
        $location_id,
        $user_id
    ]);

    if ($result) {
        $new_user_id = $conn->lastInsertId();

        logActivity(
            $conn,
            $user_id,
            $creator['name'],
            $creator['role'],
            'create_user',
            "Created new user: {$data->name} (Role: {$data->role})",
            [
                'new_user_id' => $new_user_id,
                'region' => $region_name_str,
                'location_id' => $location_id
            ]
        );

        echo json_encode(["success" => true, "message" => "User created successfully", "user_id" => $new_user_id]);
    } else {
        echo json_encode(["error" => "Failed to create user"]);
    }

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>