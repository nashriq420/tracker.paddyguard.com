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

$seasonId = isset($data['id']) && $data['id'] !== '' ? (int) $data['id'] : 0;
$trialId = isset($data['trial_id']) ? (int) $data['trial_id'] : 0;

try {
    if ($seasonId > 0) {
        $stmt = $conn->prepare("SELECT * FROM trial_seasons WHERE id = ?");
        $stmt->execute([$seasonId]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$existing) {
            http_response_code(404);
            die(json_encode(['error' => 'Season not found']));
        }
        $trial = trialFetchAndAuthorizeTrial($conn, $user, (int) $existing['trial_id']);

        $seasonStartDate = trialNormalizeNullableDate($data['season_start_date'] ?? $existing['season_start_date']);
        $harvestDate = trialNormalizeNullableDate($data['harvest_date'] ?? null);
        $totalYieldKg = trialNormalizeNullableFloat($data['total_yield_kg'] ?? null);
        $yieldPerHaKg = trialNormalizeNullableFloat($data['yield_per_ha_kg'] ?? null);
        $controlYieldKg = trialNormalizeNullableFloat($data['control_yield_kg'] ?? null);
        $status = trim((string) ($data['status'] ?? $existing['status']));
        $notes = trialNormalizeNullableText($data['notes'] ?? null);

        if (!in_array($status, ['pending', 'ongoing', 'completed'], true)) {
            $status = 'ongoing';
        }

        // Auto-compute yield/ha when total yield and trial area are available and user didn't supply manual value
        if ($yieldPerHaKg === null && $totalYieldKg !== null && !empty($trial['area_ha']) && (float) $trial['area_ha'] > 0) {
            $yieldPerHaKg = round($totalYieldKg / (float) $trial['area_ha'], 2);
        }

        $upd = $conn->prepare("
            UPDATE trial_seasons
            SET season_start_date = ?, harvest_date = ?, total_yield_kg = ?,
                yield_per_ha_kg = ?, control_yield_kg = ?, status = ?, notes = ?
            WHERE id = ?
        ");
        $upd->execute([
            $seasonStartDate,
            $harvestDate,
            $totalYieldKg,
            $yieldPerHaKg,
            $controlYieldKg,
            $status,
            $notes,
            $seasonId,
        ]);

        trialEnsureSixSprays($conn, $seasonId);

        logActivity(
            $conn,
            $user['id'],
            $user['name'],
            $user['role'],
            'update_trial_season',
            "Updated trial {$trial['plot_number']} ({$existing['year']} Season {$existing['season']})",
            [
                'trial_id' => $trial['id'],
                'season_id' => $seasonId,
                'plot_lot' => $trial['plot_number'],
            ]
        );

        echo json_encode([
            'success' => true,
            'message' => 'Season updated successfully',
            'season_id' => $seasonId,
        ]);
    } else {
        if ($trialId <= 0) {
            http_response_code(400);
            die(json_encode(['error' => 'trial_id is required']));
        }
        $trial = trialFetchAndAuthorizeTrial($conn, $user, $trialId);

        $year = trialNormalizeNullableInt($data['year'] ?? null);
        $season = trim((string) ($data['season'] ?? ''));

        if (!$year || $year < 2000 || $year > 2100 || !in_array($season, ['1', '2'], true)) {
            http_response_code(400);
            die(json_encode(['error' => 'Valid year and season (1 or 2) are required']));
        }

        // Prevent duplicate year/season
        $dup = $conn->prepare("SELECT id FROM trial_seasons WHERE trial_id = ? AND year = ? AND season = ?");
        $dup->execute([$trialId, $year, $season]);
        if ($dup->fetch()) {
            http_response_code(409);
            die(json_encode(['error' => "Season {$season} ({$year}) already exists for this trial"]));
        }

        $seasonStartDate = trialNormalizeNullableDate($data['season_start_date'] ?? null);
        $harvestDate = trialNormalizeNullableDate($data['harvest_date'] ?? null);
        $totalYieldKg = trialNormalizeNullableFloat($data['total_yield_kg'] ?? null);
        $yieldPerHaKg = trialNormalizeNullableFloat($data['yield_per_ha_kg'] ?? null);
        $controlYieldKg = trialNormalizeNullableFloat($data['control_yield_kg'] ?? null);
        $status = trim((string) ($data['status'] ?? 'ongoing'));
        $notes = trialNormalizeNullableText($data['notes'] ?? null);

        if (!in_array($status, ['pending', 'ongoing', 'completed'], true)) {
            $status = 'ongoing';
        }

        if ($yieldPerHaKg === null && $totalYieldKg !== null && !empty($trial['area_ha']) && (float) $trial['area_ha'] > 0) {
            $yieldPerHaKg = round($totalYieldKg / (float) $trial['area_ha'], 2);
        }

        $ins = $conn->prepare("
            INSERT INTO trial_seasons (
                trial_id, year, season, season_start_date, harvest_date,
                total_yield_kg, yield_per_ha_kg, control_yield_kg, status, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $ins->execute([
            $trialId,
            $year,
            $season,
            $seasonStartDate,
            $harvestDate,
            $totalYieldKg,
            $yieldPerHaKg,
            $controlYieldKg,
            $status,
            $notes,
        ]);
        $newSeasonId = (int) $conn->lastInsertId();

        // Automatically create 5 scheduled sprays (+ optional 6th) for this season
        trialEnsureSixSprays($conn, $newSeasonId);

        logActivity(
            $conn,
            $user['id'],
            $user['name'],
            $user['role'],
            'create_trial_season',
            "Added {$year} Season {$season} to trial {$trial['plot_number']}",
            [
                'trial_id' => $trialId,
                'season_id' => $newSeasonId,
                'plot_lot' => $trial['plot_number'],
            ]
        );

        echo json_encode([
            'success' => true,
            'message' => 'Season created with 5 scheduled sprays (+ optional 6th)',
            'season_id' => $newSeasonId,
        ]);
    }
} catch (PDOException $e) {
    error_log('save_season error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Database error while saving season']);
}
