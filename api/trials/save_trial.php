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

$trialId = isset($data['id']) && $data['id'] !== '' ? (int) $data['id'] : 0;
$plotNumber = trialNormalizeNullableText($data['plot_number'] ?? null);
$trialName = trim((string) ($data['trial_name'] ?? ''));
$personInCharge = trialNormalizeNullableText($data['person_in_charge'] ?? null);
$picPhone = trialNormalizeNullableText($data['pic_phone'] ?? null);
$locationText = trialNormalizeNullableText($data['location_text'] ?? null);
$startDate = trialNormalizeNullableDate($data['start_date'] ?? null);
$variety = trialNormalizeNullableText($data['variety'] ?? null);
$areaHa = trialNormalizeNullableFloat($data['area_ha'] ?? null);
$treatmentNotes = trialNormalizeNullableText($data['treatment_notes'] ?? null);
$status = trim((string) ($data['status'] ?? 'active'));

if (!in_array($status, ['planned', 'active', 'completed', 'archived'], true)) {
    $status = 'active';
}

if ($trialName === '') {
    http_response_code(400);
    die(json_encode(['error' => 'Trial name (title) is required']));
}

// Parse optional multiple plots array: [{ plot_number, owner_name, owner_phone }, ...]
$plotsInput = isset($data['plots']) && is_array($data['plots']) ? $data['plots'] : null;
$normalizedPlots = [];
if ($plotsInput !== null) {
    foreach ($plotsInput as $p) {
        if (!is_array($p)) {
            continue;
        }
        $pNum = trialNormalizeNullableText($p['plot_number'] ?? null);
        $pOwner = trialNormalizeNullableText($p['owner_name'] ?? null);
        $pPhone = trialNormalizeNullableText($p['owner_phone'] ?? null);
        $pArea = trialNormalizeNullableFloat($p['area_ha'] ?? null);
        $pNotes = trialNormalizeNullableText($p['notes'] ?? null);
        if ($pNum === null && $pOwner === null && $pPhone === null && $pArea === null && $pNotes === null) {
            continue;
        }
        $normalizedPlots[] = [
            'plot_number' => $pNum,
            'owner_name' => $pOwner,
            'owner_phone' => $pPhone,
            'area_ha' => $pArea,
            'notes' => $pNotes,
        ];
    }
    // Sync primary plot number and summed Trial Area (ha) from the plots.
    // Do NOT overwrite Person In Charge (person_in_charge / pic_phone) with plot owner.
    if (!empty($normalizedPlots)) {
        $plotNumber = $normalizedPlots[0]['plot_number'];

        $totalArea = 0.0;
        $hasArea = false;
        foreach ($normalizedPlots as $pl) {
            if ($pl['area_ha'] !== null) {
                $totalArea += (float) $pl['area_ha'];
                $hasArea = true;
            }
        }
        $areaHa = $hasArea ? round($totalArea, 4) : null;
    } else {
        $plotNumber = null;
        $areaHa = null;
    }
} elseif ($plotNumber !== null || $personInCharge !== null || $picPhone !== null) {
    // Legacy single-plot payload fallback
    $normalizedPlots[] = [
        'plot_number' => $plotNumber,
        'owner_name' => $personInCharge,
        'owner_phone' => $picPhone,
        'area_ha' => null,
        'notes' => null,
    ];
}

$trialLogLabel = $plotNumber ? "{$plotNumber} - {$trialName}" : $trialName;

$reqLocationId = trialNormalizeNullableInt($data['location_id'] ?? null);
$reqCoopId = trialNormalizeNullableInt($data['cooperation_id'] ?? null);
$reqRegionId = trialNormalizeNullableInt($data['region_id'] ?? null);

try {
    if ($trialId > 0) {
        $existing = trialFetchAndAuthorizeTrial($conn, $user, $trialId);

        $meta = trialResolveLocationMetadata($conn, $reqLocationId, $reqCoopId, $reqRegionId);

        // Enforce PPK scope on reassignment for region_manager
        if ($user['role'] === 'region_manager') {
            if (!empty($user['cooperation_id'])) {
                if (!empty($meta['cooperation_id']) && (int) $meta['cooperation_id'] !== (int) $user['cooperation_id']) {
                    http_response_code(403);
                    die(json_encode(['error' => 'You can only assign trials to your own PPK']));
                }
                $meta['cooperation_id'] = (int) $user['cooperation_id'];
                $meta['ppk_name'] = $user['cooperation_name'] ?: $meta['ppk_name'];
                $meta['region_id'] = $user['region_id'] ? (int) $user['region_id'] : $meta['region_id'];
                $meta['region_name'] = $user['authority'] ?: $user['region_name'] ?: $meta['region_name'];
            } elseif (!empty($user['region_id'])) {
                if (!empty($meta['region_id']) && (int) $meta['region_id'] !== (int) $user['region_id']) {
                    http_response_code(403);
                    die(json_encode(['error' => 'You can only assign trials within your own region']));
                }
                $meta['region_id'] = (int) $user['region_id'];
                $meta['region_name'] = $user['authority'] ?: $user['region_name'] ?: $meta['region_name'];
            }
        }

        $finalLocationText = $locationText ?: $meta['location_name'] ?: null;

        $stmt = $conn->prepare("
            UPDATE trials
            SET plot_number = ?, trial_name = ?, location_id = ?, cooperation_id = ?, region_id = ?,
                region_name = ?, ppk_name = ?, location_text = ?, person_in_charge = ?, pic_phone = ?,
                start_date = ?, variety = ?, area_ha = ?, treatment_notes = ?, status = ?
            WHERE id = ?
        ");
        $stmt->execute([
            $plotNumber,
            $trialName,
            $meta['location_id'],
            $meta['cooperation_id'],
            $meta['region_id'],
            $meta['region_name'] ?: $existing['region_name'],
            $meta['ppk_name'] ?: $existing['ppk_name'],
            $finalLocationText,
            $personInCharge,
            $picPhone,
            $startDate,
            $variety,
            $areaHa,
            $treatmentNotes,
            $status,
            $trialId,
        ]);

        // Replace trial_plots rows when plots array is supplied
        if ($plotsInput !== null) {
            $delPlots = $conn->prepare("DELETE FROM trial_plots WHERE trial_id = ?");
            $delPlots->execute([$trialId]);
            if (!empty($normalizedPlots)) {
                $insPlot = $conn->prepare("
                    INSERT INTO trial_plots (trial_id, plot_number, owner_name, owner_phone, area_ha, notes, sort_order)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                ");
                foreach ($normalizedPlots as $idx => $pl) {
                    $insPlot->execute([
                        $trialId,
                        $pl['plot_number'],
                        $pl['owner_name'],
                        $pl['owner_phone'],
                        $pl['area_ha'],
                        $pl['notes'],
                        $idx,
                    ]);
                }
            }
        }

        logActivity(
            $conn,
            $user['id'],
            $user['name'],
            $user['role'],
            'update_trial',
            "Updated trial: {$trialLogLabel}",
            [
                'trial_id' => $trialId,
                'plot_lot' => $plotNumber,
                'region_name' => $meta['region_name'] ?: $existing['region_name'],
                'location_name' => $finalLocationText,
            ]
        );

        echo json_encode([
            'success' => true,
            'message' => 'Trial updated successfully',
            'trial_id' => $trialId,
        ]);
    } else {
        $meta = trialResolveLocationMetadata($conn, $reqLocationId, $reqCoopId, $reqRegionId);

        if ($user['role'] === 'region_manager') {
            if (!empty($user['cooperation_id'])) {
                if (!empty($meta['cooperation_id']) && (int) $meta['cooperation_id'] !== (int) $user['cooperation_id']) {
                    http_response_code(403);
                    die(json_encode(['error' => 'You can only create trials for your own PPK']));
                }
                $meta['cooperation_id'] = (int) $user['cooperation_id'];
                $meta['ppk_name'] = $user['cooperation_name'] ?: $meta['ppk_name'];
                $meta['region_id'] = $user['region_id'] ? (int) $user['region_id'] : $meta['region_id'];
                $meta['region_name'] = $user['authority'] ?: $user['region_name'] ?: $meta['region_name'];
            } elseif (!empty($user['region_id'])) {
                if (!empty($meta['region_id']) && (int) $meta['region_id'] !== (int) $user['region_id']) {
                    http_response_code(403);
                    die(json_encode(['error' => 'You can only create trials within your own region']));
                }
                $meta['region_id'] = (int) $user['region_id'];
                $meta['region_name'] = $user['authority'] ?: $user['region_name'] ?: $meta['region_name'];
            } else {
                $meta['region_name'] = $user['authority'] ?: $user['region'] ?: $meta['region_name'];
            }
        }

        $finalLocationText = $locationText ?: $meta['location_name'] ?: null;

        $stmt = $conn->prepare("
            INSERT INTO trials (
                plot_number, trial_name, location_id, cooperation_id, region_id,
                region_name, ppk_name, location_text, person_in_charge, pic_phone,
                start_date, variety, area_ha, treatment_notes, status, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $plotNumber,
            $trialName,
            $meta['location_id'],
            $meta['cooperation_id'],
            $meta['region_id'],
            $meta['region_name'],
            $meta['ppk_name'],
            $finalLocationText,
            $personInCharge,
            $picPhone,
            $startDate,
            $variety,
            $areaHa,
            $treatmentNotes,
            $status,
            $user['id'],
        ]);
        $newTrialId = (int) $conn->lastInsertId();

        // Save multiple plots / participants
        if (!empty($normalizedPlots)) {
            $insPlot = $conn->prepare("
                INSERT INTO trial_plots (trial_id, plot_number, owner_name, owner_phone, area_ha, notes, sort_order)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ");
            foreach ($normalizedPlots as $idx => $pl) {
                $insPlot->execute([
                    $newTrialId,
                    $pl['plot_number'],
                    $pl['owner_name'],
                    $pl['owner_phone'],
                    $pl['area_ha'],
                    $pl['notes'],
                    $idx,
                ]);
            }
        }

        // Optionally seed an initial season if provided
        $initYear = trialNormalizeNullableInt($data['initial_year'] ?? null);
        $initSeason = trim((string) ($data['initial_season'] ?? ''));
        if ($initYear && in_array($initSeason, ['1', '2'], true)) {
            $sStmt = $conn->prepare("
                INSERT INTO trial_seasons (trial_id, year, season, season_start_date, status)
                VALUES (?, ?, ?, ?, 'ongoing')
            ");
            $sStmt->execute([$newTrialId, $initYear, $initSeason, $startDate]);
            $seasonId = (int) $conn->lastInsertId();
            trialEnsureSixSprays($conn, $seasonId);
        }

        logActivity(
            $conn,
            $user['id'],
            $user['name'],
            $user['role'],
            'create_trial',
            "Created trial: {$trialLogLabel}",
            [
                'trial_id' => $newTrialId,
                'plot_lot' => $plotNumber,
                'region_name' => $meta['region_name'],
                'location_name' => $finalLocationText,
            ]
        );

        echo json_encode([
            'success' => true,
            'message' => 'Trial created successfully',
            'trial_id' => $newTrialId,
        ]);
    }
} catch (PDOException $e) {
    error_log('save_trial error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Database error while saving trial']);
}
