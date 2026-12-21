<?php
error_reporting(E_ALL);
ini_set('display_errors', 0);

require_once __DIR__ . '/../../vendor/autoload.php';
require_once __DIR__ . '/trial_auth.php';

trialSendCorsHeaders('GET, POST, OPTIONS');

if (!isset($conn)) {
    http_response_code(500);
    die(json_encode(['error' => 'Database connection failed']));
}

$user = trialRequireAuth($conn);

$trialId = isset($_GET['id']) ? (int) $_GET['id'] : 0;
if ($trialId <= 0) {
    $input = json_decode(file_get_contents('php://input'), true);
    $trialId = isset($input['id']) ? (int) $input['id'] : 0;
}

if ($trialId <= 0) {
    http_response_code(400);
    die(json_encode(['error' => 'Valid trial id is required']));
}

if (!class_exists('TCPDF')) {
    http_response_code(500);
    die(json_encode(['error' => 'TCPDF library is not available on the server']));
}

try {
    $trial = trialFetchAndAuthorizeTrial($conn, $user, $trialId);
    $trial['ppk_display'] = $trial['joined_ppk_name'] ?: $trial['ppk_name'] ?: null;
    $trial['region_display'] = $trial['authority'] ?: $trial['joined_region_name'] ?: $trial['region_name'] ?: null;
    $trial['location_display'] = $trial['location_text'] ?: $trial['joined_location_name'] ?: null;

    // Fetch plots / participants for this trial
    $plotStmt = $conn->prepare("
        SELECT plot_number, owner_name, owner_phone, area_ha
        FROM trial_plots
        WHERE trial_id = ?
        ORDER BY sort_order ASC, id ASC
    ");
    $plotStmt->execute([$trialId]);
    $trialPlots = $plotStmt->fetchAll(PDO::FETCH_ASSOC);
    if (empty($trialPlots) && !empty($trial['plot_number'])) {
        $trialPlots[] = [
            'plot_number' => $trial['plot_number'],
            'owner_name' => null,
            'owner_phone' => null,
            'area_ha' => $trial['area_ha'],
        ];
    }

    // Fetch seasons
    $seasonStmt = $conn->prepare("
        SELECT *
        FROM trial_seasons
        WHERE trial_id = ?
        ORDER BY year ASC, season ASC
    ");
    $seasonStmt->execute([$trialId]);
    $seasons = $seasonStmt->fetchAll(PDO::FETCH_ASSOC);

    // Fetch sprays
    $sprayStmt = $conn->prepare("
        SELECT sp.*
        FROM trial_sprays sp
        JOIN trial_seasons ts ON sp.trial_season_id = ts.id
        WHERE ts.trial_id = ?
        ORDER BY sp.trial_season_id ASC, sp.spray_number ASC
    ");
    $sprayStmt->execute([$trialId]);
    $allSprays = $sprayStmt->fetchAll(PDO::FETCH_ASSOC);

    // Fetch photos
    $photoStmt = $conn->prepare("
        SELECT p.*, u.name AS uploaded_by_name
        FROM trial_spray_photos p
        LEFT JOIN users u ON p.uploaded_by = u.id
        WHERE p.trial_id = ?
        ORDER BY p.trial_season_id ASC, p.spray_number ASC, p.taken_at ASC, p.id ASC
    ");
    $photoStmt->execute([$trialId]);
    $allPhotos = $photoStmt->fetchAll(PDO::FETCH_ASSOC);

    $photosBySpray = [];
    $photosBySeason = [];
    foreach ($allPhotos as $photo) {
        $photosBySpray[(int) $photo['trial_spray_id']][] = $photo;
        $photosBySeason[(int) $photo['trial_season_id']][] = $photo;
    }

    $spraysBySeason = [];
    foreach ($allSprays as $spray) {
        $spray['photos'] = $photosBySpray[(int) $spray['id']] ?? [];
        $spraysBySeason[(int) $spray['trial_season_id']][] = $spray;
    }

    foreach ($seasons as &$season) {
        $sid = (int) $season['id'];
        if (count($spraysBySeason[$sid] ?? []) < 6) {
            trialEnsureSixSprays($conn, $sid);
            $reStmt = $conn->prepare("SELECT * FROM trial_sprays WHERE trial_season_id = ? ORDER BY spray_number ASC");
            $reStmt->execute([$sid]);
            $spraysBySeason[$sid] = [];
            foreach ($reStmt->fetchAll(PDO::FETCH_ASSOC) as $rs) {
                $rs['photos'] = $photosBySpray[(int) $rs['id']] ?? [];
                $spraysBySeason[$sid][] = $rs;
            }
        }
        $season['sprays'] = $spraysBySeason[$sid] ?? [];
        $season['full_gallery'] = $photosBySeason[$sid] ?? [];
    }
    unset($season);

    // Build PDF
    $tempFiles = [];
    $pdf = new class('P', 'mm', 'A4', true, 'UTF-8', false) extends TCPDF {
        public string $reportTitle = '';
        public function Footer()
        {
            $this->SetY(-12);
            $this->SetFont('helvetica', 'I', 8);
            $this->SetTextColor(120, 120, 120);
            $this->Cell(0, 8, 'Paddy Guard Trial Report  |  ' . $this->reportTitle . '  |  Page ' . $this->getAliasNumPage() . ' of ' . $this->getAliasNbPages(), 0, 0, 'C');
        }
    };
    $pdf->reportTitle = $trial['trial_name'] ?: 'Trial Report';

    $pdf->SetCreator('Paddy Guard System');
    $pdf->SetAuthor($user['name'] ?? 'Paddy Guard');
    $pdf->SetTitle('Trial Report - ' . ($trial['trial_name'] ?: 'Trial #' . $trialId));
    $pdf->SetSubject('Paddy Guard Field Trial Report');
    $pdf->setPrintHeader(false);
    $pdf->setPrintFooter(true);
    $pdf->SetMargins(12, 12, 12);
    $pdf->SetAutoPageBreak(true, 18);
    $pdf->SetFont('helvetica', '', 9);
    $pdf->AddPage();

    // Header Banner
    $bannerHtml = '
    <table cellpadding="10" cellspacing="0" style="width:100%; background-color:#065f46; color:#ffffff; border-radius:6px;">
        <tr>
            <td width="70%">
                <span style="font-size:18pt; font-weight:bold;">Paddy Guard — Trial Report</span><br/>
                <span style="font-size:11pt; color:#d1fae5;">' . pdfEsc($trial['trial_name']) . '</span>
            </td>
            <td width="30%" align="right" style="font-size:8.5pt; color:#d1fae5;">
                Generated: ' . date('Y-m-d H:i') . '<br/>
                By: ' . pdfEsc($user['name']) . '<br/>
                Role: ' . pdfEsc($user['role'] === 'admin' ? 'Administrator' : 'PPK Manager') . '
            </td>
        </tr>
    </table>';
    $pdf->writeHTML($bannerHtml, true, false, true, false, '');
    $pdf->Ln(3);

    // Trial Overview Section
    $pdf->writeHTML('<h3 style="color:#065f46; font-size:12pt; border-bottom:1px solid #10b981; padding-bottom:3px;">1. Trial Overview</h3>', true, false, true, false, '');

    $overviewHtml = '
    <table cellpadding="6" cellspacing="0" border="1" style="width:100%; border-color:#d1d5db; font-size:9pt;">
        <tr>
            <td width="22%" style="background-color:#f3f4f6;"><b>Trial Title</b></td>
            <td width="28%">' . pdfDno($trial['trial_name']) . '</td>
            <td width="22%" style="background-color:#f3f4f6;"><b>Plot Number</b></td>
            <td width="28%">' . pdfDno($trial['plot_number']) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>Location</b></td>
            <td>' . pdfDno($trial['location_display']) . '</td>
            <td style="background-color:#f3f4f6;"><b>PPK / Cooperation</b></td>
            <td>' . pdfDno($trial['ppk_display']) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>Region / Authority</b></td>
            <td>' . pdfDno($trial['region_display']) . '</td>
            <td style="background-color:#f3f4f6;"><b>Status</b></td>
            <td>' . pdfEsc(ucfirst($trial['status'] ?? 'active')) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>Person In Charge</b></td>
            <td>' . pdfDno($trial['person_in_charge']) . '</td>
            <td style="background-color:#f3f4f6;"><b>PIC Phone</b></td>
            <td>' . pdfDno($trial['pic_phone']) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>Trial Start Date</b></td>
            <td>' . pdfDno($trial['start_date']) . '</td>
            <td style="background-color:#f3f4f6;"><b>Paddy Variety</b></td>
            <td>' . pdfDno($trial['variety']) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>Area (ha)</b></td>
            <td>' . pdfDnoNum($trial['area_ha'], 4, 'ha') . '</td>
            <td style="background-color:#f3f4f6;"><b>Total Seasons / Photos</b></td>
            <td>' . count($seasons) . ' season(s) / ' . count($allPhotos) . ' photo(s)</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>Treatment / Protocol Notes</b></td>
            <td colspan="3">' . pdfDno($trial['treatment_notes'], true) . '</td>
        </tr>
    </table>';
    $pdf->writeHTML($overviewHtml, true, false, true, false, '');
    $pdf->Ln(3);

    // Plots & Owners / Participants Table
    $pdf->writeHTML('<h4 style="color:#1f2937; font-size:10.5pt;">Plots &amp; Owners / Participants (' . count($trialPlots) . ')</h4>', true, false, true, false, '');
    if (empty($trialPlots)) {
        $pdf->writeHTML('<p style="color:#6b7280; font-style:italic;">Data not obtain — No plots or participants recorded.</p>', true, false, true, false, '');
    } else {
        $plotRowsHtml = '';
        $pdfAreaSum = 0.0;
        $pdfHasArea = false;
        foreach ($trialPlots as $pi => $pl) {
            if ($pl['area_ha'] !== null && $pl['area_ha'] !== '') {
                $pdfAreaSum += (float) $pl['area_ha'];
                $pdfHasArea = true;
            }
            $plotRowsHtml .= '
            <tr>
                <td width="7%" align="center">' . ($pi + 1) . '</td>
                <td width="23%">' . pdfDno($pl['plot_number']) . '</td>
                <td width="32%">' . pdfDno($pl['owner_name']) . '</td>
                <td width="20%">' . pdfDno($pl['owner_phone']) . '</td>
                <td width="18%" align="right">' . pdfDnoNum($pl['area_ha'], 4, 'ha') . '</td>
            </tr>';
        }
        $totalAreaCell = $pdfHasArea ? number_format($pdfAreaSum, 4) . ' ha' : '<i style="color:#6b7280;">Data not obtain</i>';
        $plotsTableHtml = '
        <table cellpadding="5" cellspacing="0" border="1" style="width:100%; border-color:#d1d5db; font-size:8.5pt;">
            <tr style="background-color:#f3f4f6; font-weight:bold;">
                <th width="7%" align="center">#</th>
                <th width="23%">Plot Number</th>
                <th width="32%">Owner / Participant Name</th>
                <th width="20%">Phone Number</th>
                <th width="18%" align="right">Area (ha)</th>
            </tr>
            ' . $plotRowsHtml . '
            <tr style="background-color:#ecfdf5; font-weight:bold;">
                <td colspan="4" align="right">Total Trial Area</td>
                <td align="right">' . $totalAreaCell . '</td>
            </tr>
        </table>';
        $pdf->writeHTML($plotsTableHtml, true, false, true, false, '');
    }
    $pdf->Ln(4);

    if (empty($seasons)) {
        $pdf->writeHTML('<p style="color:#6b7280; font-style:italic;">Data not obtain — No seasons have been recorded for this trial yet.</p>', true, false, true, false, '');
    } else {
        $sectionIdx = 2;
        foreach ($seasons as $season) {
            $seasonTitle = $season['year'] . ' — Season ' . $season['season'];
            $pdf->writeHTML('<h3 style="color:#065f46; font-size:12pt; border-bottom:1px solid #10b981; padding-bottom:3px;">' . $sectionIdx . '. ' . pdfEsc($seasonTitle) . '</h3>', true, false, true, false, '');

            $completedCount = 0;
            foreach ($season['sprays'] as $sp) {
                if (($sp['status'] ?? '') === 'completed') {
                    $completedCount++;
                }
            }

            $yieldCompare = 'Data not obtain';
            if ($season['total_yield_kg'] !== null && $season['control_yield_kg'] !== null && (float) $season['control_yield_kg'] > 0) {
                $diff = (float) $season['total_yield_kg'] - (float) $season['control_yield_kg'];
                $pct = ($diff / (float) $season['control_yield_kg']) * 100;
                $sign = $diff >= 0 ? '+' : '';
                $yieldCompare = $sign . number_format($diff, 2) . ' kg (' . $sign . number_format($pct, 1) . '%)';
            }

            $seasonHtml = '
            <table cellpadding="6" cellspacing="0" border="1" style="width:100%; border-color:#bbf7d0; font-size:9pt;">
                <tr style="background-color:#ecfdf5;">
                    <td width="25%"><b>Total Yield (kg)</b><br/><span style="font-size:11pt; color:#047857;"><b>' . pdfDnoNum($season['total_yield_kg'], 2, 'kg') . '</b></span></td>
                    <td width="25%"><b>Yield per ha (kg/ha)</b><br/>' . pdfDnoNum($season['yield_per_ha_kg'], 2, 'kg/ha') . '</td>
                    <td width="25%"><b>Control Plot Yield</b><br/>' . pdfDnoNum($season['control_yield_kg'], 2, 'kg') . '</td>
                    <td width="25%"><b>Yield vs Control</b><br/>' . ($yieldCompare === 'Data not obtain' ? '<i style="color:#6b7280;">Data not obtain</i>' : pdfEsc($yieldCompare)) . '</td>
                </tr>
                <tr>
                    <td><b>Season Start:</b> ' . pdfDno($season['season_start_date']) . '</td>
                    <td><b>Harvest Date:</b> ' . pdfDno($season['harvest_date']) . '</td>
                    <td><b>Sprays Completed:</b> ' . $completedCount . ' / 6</td>
                    <td><b>Status:</b> ' . pdfEsc(ucfirst($season['status'] ?? 'ongoing')) . '</td>
                </tr>
                <tr>
                    <td colspan="4"><b>Season Notes:</b> ' . pdfDno($season['notes'], true) . '</td>
                </tr>
            </table>';
            $pdf->writeHTML($seasonHtml, true, false, true, false, '');
            $pdf->Ln(3);

            // 6 Scheduled Sprays Summary Table
            $pdf->writeHTML('<h4 style="color:#1f2937; font-size:10.5pt;">Scheduled Spray Log (6 Sprays)</h4>', true, false, true, false, '');
            $sprayRows = '';
            foreach ($season['sprays'] as $sp) {
                $dasText = ($sp['days_after_sowing'] !== null && $sp['days_after_sowing'] !== '') ? pdfEsc($sp['days_after_sowing'] . ' d') : '<i style="color:#6b7280;">Data not obtain</i>';
                $sprayRows .= '
                <tr>
                    <td width="8%" align="center"><b>#' . (int) $sp['spray_number'] . '</b></td>
                    <td width="11%">' . pdfEsc(ucfirst($sp['status'] ?? 'pending')) . '</td>
                    <td width="12%">' . pdfDno($sp['scheduled_date']) . '</td>
                    <td width="12%">' . pdfDno($sp['actual_date']) . '</td>
                    <td width="8%">' . $dasText . '</td>
                    <td width="16%">' . pdfDno($sp['product_used']) . '</td>
                    <td width="12%">' . pdfDno($sp['dosage']) . '</td>
                    <td width="21%">' . pdfDno($sp['remarks']) . '</td>
                </tr>';
            }

            $spraysTable = '
            <table cellpadding="4" cellspacing="0" border="1" style="width:100%; border-color:#d1d5db; font-size:7.8pt;">
                <tr style="background-color:#f3f4f6; font-weight:bold;">
                    <th width="8%" align="center">Spray</th>
                    <th width="11%">Status</th>
                    <th width="12%">Scheduled</th>
                    <th width="12%">Actual Date</th>
                    <th width="8%">DAS</th>
                    <th width="16%">Product</th>
                    <th width="12%">Dosage</th>
                    <th width="21%">Remarks</th>
                </tr>
                ' . $sprayRows . '
            </table>';
            $pdf->writeHTML($spraysTable, true, false, true, false, '');
            $pdf->Ln(3);

            // Per-Spray Galleries (1..6)
            $pdf->writeHTML('<h4 style="color:#1f2937; font-size:10.5pt;">Per-Spray Galleries (' . pdfEsc($seasonTitle) . ')</h4>', true, false, true, false, '');

            foreach ($season['sprays'] as $sp) {
                $sprayNum = (int) $sp['spray_number'];
                $photos = $sp['photos'] ?? [];

                $pdf->SetFont('helvetica', 'B', 9.5);
                $pdf->SetTextColor(6, 95, 70);
                $pdf->Cell(0, 6, "Spray #{$sprayNum} Gallery (" . count($photos) . " photo(s))", 0, 1, 'L');
                $pdf->SetTextColor(0, 0, 0);
                $pdf->SetFont('helvetica', '', 8.5);

                if (empty($photos)) {
                    $pdf->SetTextColor(120, 120, 120);
                    $pdf->SetFont('helvetica', 'I', 8.5);
                    $pdf->Cell(0, 6, "Data not obtain — No photos uploaded for Spray #{$sprayNum}.", 0, 1, 'L');
                    $pdf->SetTextColor(0, 0, 0);
                    $pdf->SetFont('helvetica', '', 8.5);
                    $pdf->Ln(1);
                    continue;
                }

                renderPdfPhotoGrid($pdf, $photos, 2, $tempFiles);
                $pdf->Ln(2);
            }

            // Full Season Gallery (all photos from all 6 scheduled sprays)
            $fullGallery = $season['full_gallery'] ?? [];
            $pdf->AddPage();
            $pdf->writeHTML('<h3 style="color:#065f46; font-size:12pt; border-bottom:1px solid #10b981; padding-bottom:3px;">Full Season Gallery — ' . pdfEsc($seasonTitle) . ' (' . count($fullGallery) . ' photo(s))</h3>', true, false, true, false, '');

            if (empty($fullGallery)) {
                $pdf->writeHTML('<p style="color:#6b7280; font-style:italic;">Data not obtain — No photos recorded across the 6 scheduled sprays for this season.</p>', true, false, true, false, '');
            } else {
                renderPdfPhotoGrid($pdf, $fullGallery, 3, $tempFiles, true);
            }

            if ($sectionIdx - 1 < count($seasons)) {
                $pdf->AddPage();
            }
            $sectionIdx++;
        }
    }

    $safeFilename = preg_replace('/[^A-Za-z0-9_-]+/', '_', $trial['plot_number'] ?: $trial['trial_name'] ?: ('trial_' . $trialId));
    $safeFilename = trim($safeFilename, '_') ?: ('trial_' . $trialId);
    $filename = 'Trial_Report_' . $safeFilename . '_' . date('Ymd') . '.pdf';

    // Output PDF binary
    header('Content-Type: application/pdf');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    $pdf->Output($filename, 'D');

    foreach ($tempFiles as $tf) {
        if (is_file($tf)) {
            @unlink($tf);
        }
    }
} catch (Throwable $e) {
    error_log('export_trial_pdf error: ' . $e->getMessage());
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Failed to generate PDF report']);
}

function pdfEsc($value): string
{
    return htmlspecialchars((string) ($value ?? ''), ENT_QUOTES, 'UTF-8');
}

function pdfDno($value, bool $nl2br = false): string
{
    $v = trim((string) ($value ?? ''));
    if ($v === '') {
        return '<i style="color:#6b7280;">Data not obtain</i>';
    }
    $esc = pdfEsc($v);
    return $nl2br ? nl2br($esc) : $esc;
}

function pdfDnoNum($value, int $decimals = 2, string $unit = ''): string
{
    if ($value === null || $value === '' || !is_numeric($value)) {
        return '<i style="color:#6b7280;">Data not obtain</i>';
    }
    return number_format((float) $value, $decimals) . ($unit !== '' ? ' ' . pdfEsc($unit) : '');
}

function resolveTrialImagePath(?string $dbFilepath, array &$tempFiles): ?string
{
    if (!$dbFilepath) {
        return null;
    }
    $clean = ltrim(str_replace('\\', '/', $dbFilepath), '/');
    if (strpos($clean, 'uploads/trials/') !== 0) {
        return null;
    }
    $allowedDir = realpath(__DIR__ . '/../../uploads/trials');
    $fullPath = realpath(__DIR__ . '/../../' . $clean);
    if (!$allowedDir || !$fullPath || strpos($fullPath, $allowedDir) !== 0 || !is_file($fullPath)) {
        return null;
    }

    $ext = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));
    if ($ext === 'webp' && function_exists('imagecreatefromwebp') && function_exists('imagepng')) {
        $img = @imagecreatefromwebp($fullPath);
        if ($img) {
            $tmp = sys_get_temp_dir() . '/trial_pdf_' . uniqid() . '.png';
            if (@imagepng($img, $tmp)) {
                imagedestroy($img);
                $tempFiles[] = $tmp;
                return $tmp;
            }
            imagedestroy($img);
        }
        return null;
    }

    return $fullPath;
}

function renderPdfPhotoGrid(TCPDF $pdf, array $photos, int $cols, array &$tempFiles, bool $showSprayBadge = false): void
{
    $marginX = 12;
    $pageUsableWidth = 210 - ($marginX * 2); // A4 width = 210mm
    $gap = 4;
    $cellWidth = ($pageUsableWidth - ($gap * ($cols - 1))) / $cols;
    $imgHeight = $cols === 2 ? 52 : 38;
    $captionHeight = $showSprayBadge ? 14 : 11;
    $rowHeight = $imgHeight + $captionHeight + 4;

    $chunks = array_chunk($photos, $cols);
    foreach ($chunks as $row) {
        if ($pdf->GetY() + $rowHeight > 275) {
            $pdf->AddPage();
        }
        $startY = $pdf->GetY();

        foreach ($row as $idx => $photo) {
            $x = $marginX + ($idx * ($cellWidth + $gap));
            $imgPath = resolveTrialImagePath($photo['filepath'] ?? null, $tempFiles);

            // Frame border
            $pdf->SetDrawColor(209, 213, 219);
            $pdf->Rect($x, $startY, $cellWidth, $imgHeight + $captionHeight);

            if ($imgPath) {
                try {
                    $pdf->Image($imgPath, $x + 1, $startY + 1, $cellWidth - 2, $imgHeight - 2, '', '', '', true, 150, '', false, false, 0, 'CM', false, false);
                } catch (Throwable $e) {
                    $pdf->SetXY($x + 2, $startY + ($imgHeight / 2) - 4);
                    $pdf->SetFont('helvetica', 'I', 7.5);
                    $pdf->SetTextColor(120, 120, 120);
                    $pdf->MultiCell($cellWidth - 4, 5, 'Image unreadable', 0, 'C');
                }
            } else {
                $pdf->SetXY($x + 2, $startY + ($imgHeight / 2) - 4);
                $pdf->SetFont('helvetica', 'I', 7.5);
                $pdf->SetTextColor(120, 120, 120);
                $pdf->MultiCell($cellWidth - 4, 5, 'File not found', 0, 'C');
            }

            $pdf->SetTextColor(31, 41, 55);
            $pdf->SetFont('helvetica', '', 7);
            $labelLines = [];
            if ($showSprayBadge) {
                $labelLines[] = 'Spray #' . (int) $photo['spray_number'];
            }
            $caption = trim((string) ($photo['caption'] ?? ''));
            $dateTaken = trim((string) ($photo['taken_at'] ?? ''));
            $labelLines[] = ($caption !== '' ? $caption : 'Data not obtain');
            $labelLines[] = 'Date: ' . ($dateTaken !== '' ? $dateTaken : 'Data not obtain');

            $pdf->SetXY($x + 1.5, $startY + $imgHeight + 0.5);
            $pdf->MultiCell($cellWidth - 3, 3.3, implode("\n", $labelLines), 0, 'L', false, 1, '', '', true, 0, false, true, $captionHeight - 1, 'T');
        }

        $pdf->SetY($startY + $rowHeight);
    }
}
