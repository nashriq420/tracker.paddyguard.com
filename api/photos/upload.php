<?php
error_reporting(E_ALL);
ini_set('display_errors', 1);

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

// Check if file and plot_id are provided
if (!isset($_FILES['photo']) || !isset($_POST['plot_id'])) {
    http_response_code(400);
    die(json_encode(["error" => "Photo and plot_id required"]));
}

$plot_id = $_POST['plot_id'];
$file = $_FILES['photo'];
$user_id = $decoded['user_id'];

// Check for upload errors
if ($file['error'] !== UPLOAD_ERR_OK) {
    $errorMessages = [
        UPLOAD_ERR_INI_SIZE => 'File too large (exceeds upload_max_filesize)',
        UPLOAD_ERR_FORM_SIZE => 'File too large (exceeds MAX_FILE_SIZE)',
        UPLOAD_ERR_PARTIAL => 'File only partially uploaded',
        UPLOAD_ERR_NO_FILE => 'No file uploaded',
        UPLOAD_ERR_NO_TMP_DIR => 'Missing temporary folder',
        UPLOAD_ERR_CANT_WRITE => 'Failed to write file to disk',
        UPLOAD_ERR_EXTENSION => 'Upload stopped by extension'
    ];
    $errorMsg = $errorMessages[$file['error']] ?? 'Unknown upload error';
    die(json_encode(["error" => $errorMsg]));
}

// Validate file type
$allowed = ['jpg', 'jpeg', 'png', 'gif'];
$filename = $file['name'];
$ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));

if (!in_array($ext, $allowed)) {
    http_response_code(400);
    die(json_encode(["error" => "Invalid file type. Only JPG, PNG, GIF allowed."]));
}

// Check file size (10MB max)
if ($file['size'] > 10 * 1024 * 1024) {
    http_response_code(400);
    die(json_encode(["error" => "File too large. Maximum 10MB."]));
}

// Extract EXIF data (GPS)
$latitude = null;
$longitude = null;

if (function_exists('exif_read_data') && in_array($ext, ['jpg', 'jpeg'])) {
    $exif = @exif_read_data($file['tmp_name']);
    
    if ($exif && isset($exif['GPSLatitude']) && isset($exif['GPSLongitude'])) {
        $latitude = gps_to_decimal($exif['GPSLatitude'], $exif['GPSLatitudeRef']);
        $longitude = gps_to_decimal($exif['GPSLongitude'], $exif['GPSLongitudeRef']);
    }
}

// Create upload directory if it doesn't exist
$upload_dir = __DIR__ . '/../../uploads/photos/';
if (!file_exists($upload_dir)) {
    if (!mkdir($upload_dir, 0777, true)) {
        die(json_encode(["error" => "Failed to create upload directory"]));
    }
}

// Check if directory is writable
if (!is_writable($upload_dir)) {
    die(json_encode(["error" => "Upload directory is not writable. Check permissions."]));
}

// Generate unique filename
$new_filename = uniqid() . '_' . time() . '.' . $ext;
$filepath = $upload_dir . $new_filename;

// Move uploaded file
if (move_uploaded_file($file['tmp_name'], $filepath)) {
    try {
        // Get plot information for activity log
        $plotStmt = $conn->prepare("SELECT plot_lot FROM plots WHERE id = ?");
        $plotStmt->execute([$plot_id]);
        $plot = $plotStmt->fetch(PDO::FETCH_ASSOC);
        
        // Save to database
        $query = "INSERT INTO photos (plot_id, farmer_id, filename, filepath, latitude, longitude) 
                  VALUES (?, ?, ?, ?, ?, ?)";
        
        $stmt = $conn->prepare($query);
        $db_filepath = '/uploads/photos/' . $new_filename;
        
        $stmt->execute([
            $plot_id,
            $user_id,
            $new_filename,
            $db_filepath,
            $latitude,
            $longitude
        ]);
        
        // Log activity
        $gpsInfo = ($latitude && $longitude) ? "with GPS coordinates" : "without GPS data";
        $description = "Uploaded photo for plot " . ($plot['plot_lot'] ?? 'Unknown') . " " . $gpsInfo;
        logActivity($conn, $user_id, $plot_id, 'Photo Uploaded', $description);
        
        echo json_encode([
            "success" => true,
            "photo_id" => $conn->lastInsertId(),
            "filename" => $new_filename,
            "filepath" => $db_filepath,
            "latitude" => $latitude,
            "longitude" => $longitude
        ]);
        
    } catch(PDOException $e) {
        // Delete uploaded file if database insert fails
        @unlink($filepath);
        http_response_code(500);
        die(json_encode(["error" => "Database error: " . $e->getMessage()]));
    }
} else {
    http_response_code(500);
    die(json_encode(["error" => "Failed to move uploaded file. Check folder permissions."]));
}

// Helper function to convert GPS coordinates
function gps_to_decimal($gps, $ref) {
    $degrees = count($gps) > 0 ? gps_frac($gps[0]) : 0;
    $minutes = count($gps) > 1 ? gps_frac($gps[1]) : 0;
    $seconds = count($gps) > 2 ? gps_frac($gps[2]) : 0;
    
    $decimal = $degrees + ($minutes / 60) + ($seconds / 3600);
    
    if ($ref == 'S' || $ref == 'W') {
        $decimal = -$decimal;
    }
    
    return $decimal;
}

function gps_frac($str) {
    $parts = explode('/', $str);
    if (count($parts) <= 0) return 0;
    if (count($parts) == 1) return $parts[0];
    return floatval($parts[0]) / floatval($parts[1]);
}
?>