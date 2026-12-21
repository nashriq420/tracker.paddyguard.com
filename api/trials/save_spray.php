<?php
require_once __DIR__ . '/trial_auth.php';
require_once __DIR__ . '/../logs/log_activity.php';

trialSendCorsHeaders('POST, PUT, OPTIONS');
if (!isset($conn)) {
    http_response_code(500);
    die(json_encode(['error' => 'Database connection failed']));
}

$user = trialRequireAuth($conn);
$data = json_decode(file_get_contents('php://input'), true);

if (!is_array($data)) {
    http_response_code(400);
    die(json_encode(['error' => 'Invalid JSON payload']));
}

$sprayId = isset($data['id']) ? (int) $data['id'] : 0;
if ($sprayId <= 0) {
    http_response_code(400);
    die(json_encode(['error' => 'Valid spray id is required']));
}

try {
    $stmt = $conn->prepare("
        SELECT sp.*, ts.trial_id, ts.year, ts.season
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

    $scheduledDate = trialNormalizeNullableDate($data['scheduled_date'] ?? null);
    $actualDate = trialNormalizeNullableDate($data['actual_date'] ?? null);
    $das = trialNormalizeNullableInt($data['days_after_sowing'] ?? null);
    $productUsed = trialNormalizeNullableText($data['product_used'] ?? null);
    $dosage = trialNormalizeNullableText($data['dosage'] ?? null);
    $weather = trialNormalizeNullableText($data['weather_condition'] ?? null);
    $status = trim((string) ($data['status'] ?? 'pending'));
    $remarks = trialNormalizeNullableText($data['remarks'] ?? null);

    if (!in_array($status, ['pending', 'completed', 'missed', 'rescheduled'], true)) {
        $status = 'pending';
    }

    $upd = $conn->prepare("
        UPDATE trial_sprays
        SET scheduled_date = ?, actual_date = ?, days_after_sowing = ?,
            product_used = ?, dosage = ?, weather_condition = ?,
            status = ?, remarks = ?
        WHERE id = ?
    ");
    $upd->execute([
        $scheduledDate,
        $actualDate,
        $das,
        $productUsed,
        $dosage,
        $weather,
        $status,
        $remarks,
        $sprayId,
    ]);

    logActivity(
        $conn,
        $user['id'],
        $user['name'],
        $user['role'],
        'update_trial_spray',
        "Updated Spray #{$spray['spray_number']} for trial {$trial['plot_number']} ({$spray['year']} S{$spray['season']})",
        [
            'trial_id' => $trial['id'],
            'spray_id' => $sprayId,
            'spray_number' => (int) $spray['spray_number'],
            'plot_lot' => $trial['plot_number'],
        ]
    );

    echo json_encode([
        'success' => true,
        'message' => 'Scheduled spray updated successfully',
    ]);
} catch (PDOException $e) {
    error_log('save_spray error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Database error while saving spray']);
}
