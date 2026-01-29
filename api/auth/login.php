<?php
// api/auth/login.php - UPDATED VERSION WITH LOGGING
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

// Disable error displaying to users, log them instead causes JSON errors
ini_set('display_errors', 0);
error_reporting(E_ALL);

require_once __DIR__ . '/connection.php';

// Include logging function
// Include logging function
require_once(__DIR__ . '/../logs/log_activity.php');

try {
    $input = file_get_contents("php://input");
    $data = json_decode($input);

    if (!$data || !isset($data->phone) || !isset($data->password)) {
        die(json_encode(["error" => "Phone and password required"]));
    }

    // Query user with location info
    // Query user with location details
    $stmt = $conn->prepare("SELECT u.*, 
                            CONCAT_WS(' - ', s.state_name, r.region_name, c.cooperation_name, l.location_name) as full_location,
                            l.location_name as location_text,
                            r.region_name as region_text,
                            r.authority
                            FROM users u
                            LEFT JOIN locations l ON u.location_id = l.id
                            LEFT JOIN cooperations c ON l.cooperation_id = c.id
                            LEFT JOIN regions r ON c.region_id = r.id
                            LEFT JOIN states s ON r.state_id = s.id
                            WHERE u.phone = ?");
    $stmt->execute([$data->phone]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user) {
        die(json_encode(["error" => "User not found"]));
    }

    // Verify password
    if (!password_verify($data->password, $user['password'])) {
        die(json_encode(["error" => "Invalid password"]));
    }

    // Create token
    $payload = [
        'iss' => "http://tracker.paddyguard.com.test",
        'aud' => "http://tracker.paddyguard.com.test",
        'iat' => time(),
        'nbf' => time(),
        'exp' => time() + (60 * 60 * 24), // 24 hours
        'user_id' => $user['id'],
        'role' => $user['role'],
        'region' => $user['authority'] ?? $user['region']
    ];

    $secret = $_ENV['JWT_SECRET'] ?? 'default_secret_please_change';
    $token = \Firebase\JWT\JWT::encode($payload, $secret, 'HS256');

    // Log successfully login
    logActivity(
        $conn,
        $user['id'],
        $user['name'],
        $user['role'],
        'login',
        "User logged in",
        [
            'region_name' => $user['region_text'] ?? $user['region'],
            'location_name' => $user['location_text'] ?? $user['location'],
            'location_id' => $user['location_id']
        ]
    );

    // Return success
    echo json_encode([
        "success" => true,
        "token" => $token,
        "user" => [
            "id" => $user['id'],
            "name" => $user['name'],
            "phone" => $user['phone'],
            "role" => $user['role'],
            "region" => $user['region_text'] ?? $user['region'],
            "location" => $user['location_text'] ?? $user['location'],
            "location_id" => $user['location_id'],
            "full_location" => $user['full_location']
        ]
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(["error" => "Login error: " . $e->getMessage()]);
}
?>