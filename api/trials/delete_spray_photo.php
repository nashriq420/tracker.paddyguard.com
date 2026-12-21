<?php
require_once __DIR__ . '/trial_auth.php';
require_once __DIR__ . '/../logs/log_activity.php';

trialSendCorsHeaders('POST, DELETE, OPTIONS');
if (!isset($conn)) {
    http_response_code(500);
    die(json_encode(['error' => 'Database connection failed']));
}

$user = trialRequireAuth($conn);
$data = json_decode(file_get_contents('php://input'), true);
$photoId = isset($data['id']) ? (int) $data['id'] : 0;

if ($photoId <= 0) {
    http_response_code(400);
    die(json_encode(['error' => 'Valid photo id is required']));
}

try {
    $stmt = $conn->prepare("SELECT * FROM trial_spray_photos WHERE id = ?");
    $stmt->execute([$photoId]);
    $photo = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$photo) {
        http_response_code(404);
        die(json_encode(['error' => 'Photo not found']));
    }

    $trial = trialFetchAndAuthorizeTrial($conn, $user, (int) $photo['trial_id']);

    $del = $conn->prepare("DELETE FROM trial_spray_photos WHERE id = ?");
    $del->execute([$photoId]);

    trialDeletePhotoFile($photo['filepath']);

    logActivity(
        $conn,
        $user['id'],
        $user['name'],
        $user['role'],
        'delete_trial_photo',
        "Deleted photo from trial {$trial['plot_number']} Spray #{$photo['spray_number']}",
        [
            'trial_id' => $trial['id'],
            'photo_id' => $photoId,
            'plot_lot' => $trial['plot_number'],
        ]
    );

    echo json_encode([
        'success' => true,
        'message' => 'Photo deleted successfully',
    ]);
} catch (PDOException $e) {
    error_log('delete_spray_photo error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Database error while deleting photo']);
}
