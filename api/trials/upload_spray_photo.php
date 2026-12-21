<?php
error_reporting(E_ALL);
ini_set('display_errors', 0);

require_once __DIR__ . '/trial_auth.php';
require_once __DIR__ . '/../logs/log_activity.php';

trialSendCorsHeaders('POST, OPTIONS');
if (!isset($conn)) {
    http_response_code(500);
    die(json_encode(['error' => 'Database connection failed']));
}

$user = trialRequireAuth($conn);

$sprayId = isset($_POST['spray_id']) ? (int) $_POST['spray_id'] : 0;
$caption = trialNormalizeNullableText($_POST['caption'] ?? null);
$takenAt = trialNormalizeNullableDate($_POST['taken_at'] ?? null);

if ($sprayId <= 0) {
    http_response_code(400);
    die(json_encode(['error' => 'Valid spray_id is required']));
}

if (!isset($_FILES['photos']) && !isset($_FILES['photo'])) {
    http_response_code(400);
    die(json_encode(['error' => 'At least one photo file is required']));
}

try {
    $stmt = $conn->prepare("
        SELECT sp.*, ts.trial_id, ts.id AS season_id, ts.year, ts.season
        FROM trial_sprays sp
        JOIN trial_seasons ts ON sp.trial_season_id = ts.id
        WHERE sp.id = ?
    ");
    $stmt->execute([$sprayId]);
    $spray = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$spray) {
        http_response_code(404);
        die(json_encode(['error' => 'Scheduled spray not found']));
    }

    $trial = trialFetchAndAuthorizeTrial($conn, $user, (int) $spray['trial_id']);

    // Normalize single or multi file upload
    $files = [];
    if (isset($_FILES['photos']) && is_array($_FILES['photos']['name'])) {
        $count = count($_FILES['photos']['name']);
        for ($i = 0; $i < $count; $i++) {
            $files[] = [
                'name' => $_FILES['photos']['name'][$i],
                'type' => $_FILES['photos']['type'][$i],
                'tmp_name' => $_FILES['photos']['tmp_name'][$i],
                'error' => $_FILES['photos']['error'][$i],
                'size' => $_FILES['photos']['size'][$i],
            ];
        }
    } elseif (isset($_FILES['photo'])) {
        $files[] = $_FILES['photo'];
    }

    $uploadDir = __DIR__ . '/../../uploads/trials/';
    if (!file_exists($uploadDir)) {
        if (!mkdir($uploadDir, 0775, true)) {
            http_response_code(500);
            die(json_encode(['error' => 'Failed to create trial uploads directory']));
        }
    }
    if (!is_writable($uploadDir)) {
        http_response_code(500);
        die(json_encode(['error' => 'Trial uploads directory is not writable']));
    }

    $allowedExt = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
    $maxSize = 10 * 1024 * 1024; // 10MB
    $uploaded = [];
    $errors = [];

    $insertStmt = $conn->prepare("
        INSERT INTO trial_spray_photos (
            trial_id, trial_season_id, trial_spray_id, spray_number,
            uploaded_by, filename, filepath, caption, taken_at, latitude, longitude
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");

    foreach ($files as $file) {
        if ($file['error'] !== UPLOAD_ERR_OK) {
            $errors[] = "{$file['name']}: upload error ({$file['error']})";
            continue;
        }
        $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
        if (!in_array($ext, $allowedExt, true)) {
            $errors[] = "{$file['name']}: invalid file type (only JPG, PNG, GIF, WEBP)";
            continue;
        }
        if ($file['size'] > $maxSize) {
            $errors[] = "{$file['name']}: exceeds 10MB limit";
            continue;
        }

        // Extract EXIF GPS if available
        $latitude = null;
        $longitude = null;
        if (function_exists('exif_read_data') && in_array($ext, ['jpg', 'jpeg'], true)) {
            $exif = @exif_read_data($file['tmp_name']);
            if ($exif && isset($exif['GPSLatitude'], $exif['GPSLongitude'], $exif['GPSLatitudeRef'], $exif['GPSLongitudeRef'])) {
                $latitude = trialGpsToDecimal($exif['GPSLatitude'], $exif['GPSLatitudeRef']);
                $longitude = trialGpsToDecimal($exif['GPSLongitude'], $exif['GPSLongitudeRef']);
            }
        }

        $newFilename = 'trial_' . $trial['id'] . '_s' . $spray['spray_number'] . '_' . uniqid() . '_' . time() . '.' . $ext;
        $destPath = $uploadDir . $newFilename;
        $dbFilepath = '/uploads/trials/' . $newFilename;

        if (!move_uploaded_file($file['tmp_name'], $destPath)) {
            $errors[] = "{$file['name']}: failed to save file";
            continue;
        }

        try {
            $insertStmt->execute([
                (int) $trial['id'],
                (int) $spray['season_id'],
                $sprayId,
                (int) $spray['spray_number'],
                (int) $user['id'],
                $newFilename,
                $dbFilepath,
                $caption,
                $takenAt,
                $latitude,
                $longitude,
            ]);
            $uploaded[] = [
                'id' => (int) $conn->lastInsertId(),
                'filename' => $newFilename,
                'filepath' => $dbFilepath,
                'spray_number' => (int) $spray['spray_number'],
                'caption' => $caption,
                'taken_at' => $takenAt,
                'latitude' => $latitude,
                'longitude' => $longitude,
                'uploaded_by_name' => $user['name'],
            ];
        } catch (PDOException $e) {
            @unlink($destPath);
            $errors[] = "{$file['name']}: database error";
        }
    }

    if (count($uploaded) === 0) {
        http_response_code(400);
        die(json_encode([
            'error' => 'No photos were uploaded',
            'details' => $errors,
        ]));
    }

    logActivity(
        $conn,
        $user['id'],
        $user['name'],
        $user['role'],
        'upload_trial_photo',
        'Uploaded ' . count($uploaded) . " photo(s) for trial {$trial['plot_number']} Spray #{$spray['spray_number']}",
        [
            'trial_id' => $trial['id'],
            'spray_id' => $sprayId,
            'spray_number' => (int) $spray['spray_number'],
            'plot_lot' => $trial['plot_number'],
        ]
    );

    echo json_encode([
        'success' => true,
        'uploaded' => $uploaded,
        'errors' => $errors,
        'message' => count($uploaded) . ' photo(s) uploaded successfully',
    ]);
} catch (PDOException $e) {
    error_log('upload_spray_photo error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Failed to upload photo(s)']);
}

function trialGpsToDecimal($gps, $ref): float
{
    $deg = count($gps) > 0 ? trialGpsFrac($gps[0]) : 0;
    $min = count($gps) > 1 ? trialGpsFrac($gps[1]) : 0;
    $sec = count($gps) > 2 ? trialGpsFrac($gps[2]) : 0;
    $dec = $deg + ($min / 60) + ($sec / 3600);
    if ($ref === 'S' || $ref === 'W') {
        $dec = -$dec;
    }
    return $dec;
}

function trialGpsFrac($str): float
{
    $parts = explode('/', (string) $str);
    if (count($parts) === 1) {
        return (float) $parts[0];
    }
    $den = (float) ($parts[1] ?? 1);
    return $den != 0.0 ? (float) $parts[0] / $den : 0.0;
}
