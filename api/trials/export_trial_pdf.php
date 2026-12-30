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

$rawInput = json_decode(file_get_contents('php://input'), true);
$trialId = isset($_GET['id']) ? (int) $_GET['id'] : 0;
if ($trialId <= 0 && is_array($rawInput)) {
    $trialId = isset($rawInput['id']) ? (int) $rawInput['id'] : 0;
}

$lang = strtolower(trim((string) ($_GET['lang'] ?? ($rawInput['lang'] ?? 'en'))));
if (!in_array($lang, ['en', 'ms'], true)) {
    $lang = 'en';
}

if ($trialId <= 0) {
    http_response_code(400);
    die(json_encode(['error' => 'Valid trial id is required']));
}

if (!class_exists('TCPDF')) {
    http_response_code(500);
    die(json_encode(['error' => 'TCPDF library is not available on the server']));
}

$translations = [
    'en' => [
        'doc_title_prefix' => 'Trial Report',
        'doc_subject' => 'Paddy Guard Field Trial Report',
        'banner_title' => 'Paddy Guard — Trial Report',
        'generated' => 'Generated',
        'by' => 'By',
        'role' => 'Role',
        'user_location' => 'Location',
        'role_admin' => 'Administrator',
        'role_ppk' => 'PPK Manager',
        'footer_note' => '* "-" means data will be updated as the latest information is uploaded.',
        'footer_prefix' => 'Paddy Guard Trial Report',
        'page' => 'Page',
        'of' => 'of',
        'sec_overview' => 'Trial Overview',
        'trial_title' => 'Trial Title',
        'location' => 'Location',
        'ppk_coop' => 'PPK / Cooperation',
        'region_authority' => 'Region / Authority',
        'status' => 'Status',
        'pic' => 'Person In Charge',
        'pic_phone' => 'PIC Phone',
        'start_date' => 'Trial Start Date',
        'variety' => 'Paddy Variety',
        'area_ha' => 'Area (ha)',
        'total_seasons_photos' => 'Total Seasons / Photos',
        'season_unit' => 'season(s)',
        'photo_unit' => 'photo(s)',
        'treatment_notes' => 'Treatment / Protocol Notes',
        'plots_heading' => 'Plots & Owners / Participants',
        'plot_number' => 'Plot Number',
        'owner_name' => 'Owner / Participant Name',
        'phone_number' => 'Phone Number',
        'total_trial_area' => 'Total Trial Area',
        'season' => 'Season',
        'total_yield' => 'Total Yield (kg)',
        'yield_per_ha' => 'Yield per ha (kg/ha)',
        'control_yield' => 'Control Plot Yield',
        'yield_vs_control' => 'Yield vs Control',
        'season_start' => 'Season Start',
        'harvest_date' => 'Harvest Date',
        'sprays_completed' => 'Sprays Completed',
        'optional_6_completed' => '(+ optional #6)',
        'season_notes' => 'Season Notes',
        'spray_log_heading' => 'Scheduled Spray Log (5 Sprays + Optional 6th)',
        'spray' => 'Spray',
        'scheduled' => 'Scheduled',
        'actual_date' => 'Actual Date',
        'das' => 'DAS',
        'product' => 'Product',
        'dosage' => 'Dosage',
        'remarks' => 'Remarks',
        'opt_short' => 'Opt',
        'per_spray_galleries' => 'Per-Spray Galleries',
        'spray_gallery' => 'Spray #{num} Gallery',
        'spray_gallery_opt' => 'Spray #{num} (Optional) Gallery',
        'full_season_gallery' => 'Full Season Gallery',
        'date' => 'Date',
        'file_prefix' => 'Trial_Report_',
        'status_map' => [
            'active' => 'Active',
            'planned' => 'Planned',
            'completed' => 'Completed',
            'archived' => 'Archived',
            'ongoing' => 'Ongoing',
            'pending' => 'Pending',
            'rescheduled' => 'Rescheduled',
            'missed' => 'Missed',
        ],
    ],
    'ms' => [
        'doc_title_prefix' => 'Laporan Percubaan',
        'doc_subject' => 'Laporan Percubaan Lapangan Paddy Guard',
        'banner_title' => 'Paddy Guard — Laporan Percubaan',
        'generated' => 'Dijana',
        'by' => 'Oleh',
        'role' => 'Peranan',
        'user_location' => 'Lokasi',
        'role_admin' => 'Pentadbir',
        'role_ppk' => 'Pengurus PPK',
        'footer_note' => '* "-" bermaksud data akan dikemas kini apabila maklumat terkini dimuat naik.',
        'footer_prefix' => 'Laporan Percubaan Paddy Guard',
        'page' => 'Halaman',
        'of' => 'daripada',
        'sec_overview' => 'Ringkasan Percubaan',
        'trial_title' => 'Tajuk Percubaan',
        'location' => 'Lokasi',
        'ppk_coop' => 'PPK / Kerjasama',
        'region_authority' => 'Wilayah / Pihak Berkuasa',
        'status' => 'Status',
        'pic' => 'Pegawai Bertanggungjawab',
        'pic_phone' => 'No. Telefon PIC',
        'start_date' => 'Tarikh Mula Percubaan',
        'variety' => 'Varieti Padi',
        'area_ha' => 'Keluasan (ha)',
        'total_seasons_photos' => 'Jumlah Musim / Foto',
        'season_unit' => 'musim',
        'photo_unit' => 'foto',
        'treatment_notes' => 'Nota Rawatan / Protokol',
        'plots_heading' => 'Plot & Pemilik / Peserta',
        'plot_number' => 'No. Plot',
        'owner_name' => 'Nama Pemilik / Peserta',
        'phone_number' => 'No. Telefon',
        'total_trial_area' => 'Jumlah Keluasan Percubaan',
        'season' => 'Musim',
        'total_yield' => 'Jumlah Hasil (kg)',
        'yield_per_ha' => 'Hasil per ha (kg/ha)',
        'control_yield' => 'Hasil Plot Kawalan',
        'yield_vs_control' => 'Hasil berbanding Kawalan',
        'season_start' => 'Mula Musim',
        'harvest_date' => 'Tarikh Tuai',
        'sprays_completed' => 'Semburan Selesai',
        'optional_6_completed' => '(+ #6 pilihan)',
        'season_notes' => 'Nota Musim',
        'spray_log_heading' => 'Log Semburan Berjadual (5 Semburan + Ke-6 Pilihan)',
        'spray' => 'Semburan',
        'scheduled' => 'Dijadualkan',
        'actual_date' => 'Tarikh Sebenar',
        'das' => 'HLT',
        'product' => 'Produk',
        'dosage' => 'Dos',
        'remarks' => 'Catatan',
        'opt_short' => 'Pilihan',
        'per_spray_galleries' => 'Galeri Mengikut Semburan',
        'spray_gallery' => 'Galeri Semburan #{num}',
        'spray_gallery_opt' => 'Galeri Semburan #{num} (Pilihan)',
        'full_season_gallery' => 'Galeri Penuh Musim',
        'date' => 'Tarikh',
        'file_prefix' => 'Laporan_Percubaan_',
        'status_map' => [
            'active' => 'Aktif',
            'planned' => 'Dirancang',
            'completed' => 'Selesai',
            'archived' => 'Diarkibkan',
            'ongoing' => 'Sedang Berjalan',
            'pending' => 'Menunggu',
            'rescheduled' => 'Dijadual Semula',
            'missed' => 'Terlepas',
        ],
    ],
];
$t = $translations[$lang];

$statusLabel = function (?string $raw, string $default = 'active') use ($t): string {
    $key = strtolower(trim((string) ($raw ?? $default)));
    return $t['status_map'][$key] ?? ucfirst($key);
};

try {
    $trial = trialFetchAndAuthorizeTrial($conn, $user, $trialId);
    $trial['ppk_display'] = $trial['joined_ppk_name'] ?: $trial['ppk_name'] ?: null;
    $trial['region_display'] = $trial['authority'] ?: $trial['joined_region_name'] ?: $trial['region_name'] ?: null;
    $trial['location_display'] = $trial['location_text'] ?: $trial['joined_location_name'] ?: null;

    // Determine user location for banner
    $userLocation = trim((string) (
        $user['location_name']
        ?: $user['location']
        ?: $user['cooperation_name']
        ?: $user['region_name']
        ?: $user['authority']
        ?: $user['region']
        ?: ''
    ));
    $userLocationDisplay = $userLocation !== '' ? $userLocation : '-';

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
        public string $footerPrefix = 'Paddy Guard Trial Report';
        public string $footerNote = '* "-" means data will be updated as the latest information is uploaded.';
        public string $pageWord = 'Page';
        public string $ofWord = 'of';
        public bool $showDataNote = false;
        public function Footer()
        {
            $this->SetFont('helvetica', 'I', 8);
            $this->SetTextColor(120, 120, 120);
            if ($this->showDataNote) {
                $this->SetY(-18);
                $this->Cell(0, 6, $this->footerNote, 0, 0, 'C');
            }
            $this->SetY(-12);
            $this->Cell(0, 8, $this->footerPrefix . '  |  ' . $this->reportTitle . '  |  ' . $this->pageWord . ' ' . $this->getAliasNumPage() . ' ' . $this->ofWord . ' ' . $this->getAliasNbPages(), 0, 0, 'C');
        }
    };
    $pdf->reportTitle = $trial['trial_name'] ?: $t['doc_title_prefix'];
    $pdf->footerPrefix = $t['footer_prefix'];
    $pdf->footerNote = $t['footer_note'];
    $pdf->pageWord = $t['page'];
    $pdf->ofWord = $t['of'];

    $pdf->SetCreator('Paddy Guard System');
    $pdf->SetAuthor($user['name'] ?? 'Paddy Guard');
    $pdf->SetTitle($t['doc_title_prefix'] . ' - ' . ($trial['trial_name'] ?: 'Trial #' . $trialId));
    $pdf->SetSubject($t['doc_subject']);
    $pdf->setPrintHeader(false);
    $pdf->setPrintFooter(true);
    $pdf->SetMargins(12, 12, 12);
    $pdf->SetAutoPageBreak(true, 18);
    $pdf->SetFont('helvetica', '', 9);
    $pdf->AddPage();

    // Header Banner with Logo, Gap between title & trial name, and User Location
    $logoPath = realpath(__DIR__ . '/../../icons/icon-192x192.png');
    $bannerStartY = $pdf->GetY();
    $roleText = $user['role'] === 'admin' ? $t['role_admin'] : $t['role_ppk'];

    $bannerHtml = '
    <table cellpadding="10" cellspacing="0" style="width:100%; background-color:#065f46; color:#ffffff; border-radius:6px;">
        <tr>
            <td width="13%" valign="middle">&nbsp;</td>
            <td width="55%" valign="middle">
                <span style="font-size:16.5pt; font-weight:bold;">' . pdfEsc($t['banner_title']) . '</span>
                <div style="font-size:8pt; line-height:8pt;">&nbsp;</div>
                <span style="font-size:11pt; color:#d1fae5;">' . pdfEsc($trial['trial_name']) . '</span>
            </td>
            <td width="32%" align="right" valign="middle" style="font-size:8.2pt; color:#d1fae5; line-height:1.45;">
                <b>' . pdfEsc($t['generated']) . ':</b> ' . date('Y-m-d H:i') . '<br/>
                <b>' . pdfEsc($t['by']) . ':</b> ' . pdfEsc($user['name']) . '<br/>
                <b>' . pdfEsc($t['role']) . ':</b> ' . pdfEsc($roleText) . '<br/>
                <b>' . pdfEsc($t['user_location']) . ':</b> ' . pdfEsc($userLocationDisplay) . '
            </td>
        </tr>
    </table>';
    $pdf->writeHTML($bannerHtml, true, false, true, false, '');
    $bannerEndY = $pdf->GetY();

    // Overlay Paddy Guard logo centered inside the left banner column
    if ($logoPath && is_file($logoPath)) {
        $bannerHeight = max(20, $bannerEndY - $bannerStartY);
        $logoBadgeSize = 18;
        $logoX = 12 + 4;
        $logoY = $bannerStartY + (($bannerHeight - $logoBadgeSize) / 2);
        $pdf->SetFillColor(255, 255, 255);
        $pdf->RoundedRect($logoX, $logoY, $logoBadgeSize, $logoBadgeSize, 3, '1111', 'F');
        try {
            $pdf->Image($logoPath, $logoX + 1.2, $logoY + 1.2, $logoBadgeSize - 2.4, $logoBadgeSize - 2.4, 'PNG', '', '', true, 150, '', false, false, 0, 'CM', false, false);
        } catch (Throwable $e) {
            // Silently ignore logo error so PDF still generates
        }
    }

    $pdf->Ln(3);

    // Trial Overview Section
    $pdf->writeHTML('<h3 style="color:#065f46; font-size:12pt; border-bottom:1px solid #10b981; padding-bottom:3px;">1. ' . pdfEsc($t['sec_overview']) . '</h3>', true, false, true, false, '');

    $overviewHtml = '
    <table cellpadding="6" cellspacing="0" border="1" style="width:100%; border-color:#d1d5db; font-size:9pt;">
        <tr>
            <td width="22%" style="background-color:#f3f4f6;"><b>' . pdfEsc($t['trial_title']) . '</b></td>
            <td width="78%" colspan="3">' . pdfDno($trial['trial_name']) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['location']) . '</b></td>
            <td>' . pdfDno($trial['location_display']) . '</td>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['ppk_coop']) . '</b></td>
            <td>' . pdfDno($trial['ppk_display']) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['region_authority']) . '</b></td>
            <td>' . pdfDno($trial['region_display']) . '</td>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['status']) . '</b></td>
            <td>' . pdfEsc($statusLabel($trial['status'] ?? 'active', 'active')) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['pic']) . '</b></td>
            <td>' . pdfDno($trial['person_in_charge']) . '</td>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['pic_phone']) . '</b></td>
            <td>' . pdfDno($trial['pic_phone']) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['start_date']) . '</b></td>
            <td>' . pdfDno($trial['start_date']) . '</td>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['variety']) . '</b></td>
            <td>' . pdfDno($trial['variety']) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['area_ha']) . '</b></td>
            <td>' . pdfDnoNum($trial['area_ha'], 4, 'ha') . '</td>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['total_seasons_photos']) . '</b></td>
            <td>' . count($seasons) . ' ' . pdfEsc($t['season_unit']) . ' / ' . count($allPhotos) . ' ' . pdfEsc($t['photo_unit']) . '</td>
        </tr>
        <tr>
            <td style="background-color:#f3f4f6;"><b>' . pdfEsc($t['treatment_notes']) . '</b></td>
            <td colspan="3">' . pdfDno($trial['treatment_notes'], true) . '</td>
        </tr>
    </table>';
    $pdf->writeHTML($overviewHtml, true, false, true, false, '');
    $pdf->Ln(3);

    // Plots & Owners / Participants Table
    $pdf->writeHTML('<h4 style="color:#1f2937; font-size:10.5pt;">' . pdfEsc($t['plots_heading']) . ' (' . count($trialPlots) . ')</h4>', true, false, true, false, '');
    if (empty($trialPlots)) {
        $pdf->writeHTML('<p style="color:#6b7280; font-style:italic;">-</p>', true, false, true, false, '');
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
        $totalAreaCell = $pdfHasArea ? number_format($pdfAreaSum, 4) . ' ha' : '<i style="color:#6b7280;">-</i>';
        $plotsTableHtml = '
        <table cellpadding="5" cellspacing="0" border="1" style="width:100%; border-color:#d1d5db; font-size:8.5pt;">
            <tr style="background-color:#f3f4f6; font-weight:bold;">
                <th width="7%" align="center">#</th>
                <th width="23%">' . pdfEsc($t['plot_number']) . '</th>
                <th width="32%">' . pdfEsc($t['owner_name']) . '</th>
                <th width="20%">' . pdfEsc($t['phone_number']) . '</th>
                <th width="18%" align="right">' . pdfEsc($t['area_ha']) . '</th>
            </tr>
            ' . $plotRowsHtml . '
            <tr style="background-color:#ecfdf5; font-weight:bold;">
                <td colspan="4" align="right">' . pdfEsc($t['total_trial_area']) . '</td>
                <td align="right">' . $totalAreaCell . '</td>
            </tr>
        </table>';
        $pdf->writeHTML($plotsTableHtml, true, false, true, false, '');
    }
    $pdf->Ln(4);

    if (empty($seasons)) {
        $pdf->writeHTML('<p style="color:#6b7280; font-style:italic;">-</p>', true, false, true, false, '');
    } else {
        $sectionIdx = 2;
        foreach ($seasons as $season) {
            $seasonTitle = $season['year'] . ' — ' . $t['season'] . ' ' . $season['season'];
            $pdf->writeHTML('<h3 style="color:#065f46; font-size:12pt; border-bottom:1px solid #10b981; padding-bottom:3px;">' . $sectionIdx . '. ' . pdfEsc($seasonTitle) . '</h3>', true, false, true, false, '');

            $completedScheduled = 0;
            $optionalCompleted = false;
            foreach ($season['sprays'] as $sp) {
                $spNum = (int) $sp['spray_number'];
                if (($sp['status'] ?? '') === 'completed') {
                    if ($spNum <= 5) {
                        $completedScheduled++;
                    } elseif ($spNum === 6) {
                        $optionalCompleted = true;
                    }
                }
            }
            $sprayProgressText = $completedScheduled . ' / 5' . ($optionalCompleted ? ' ' . $t['optional_6_completed'] : '');

            $yieldCompare = '-';
            if ($season['total_yield_kg'] !== null && $season['control_yield_kg'] !== null && (float) $season['control_yield_kg'] > 0) {
                $diff = (float) $season['total_yield_kg'] - (float) $season['control_yield_kg'];
                $pct = ($diff / (float) $season['control_yield_kg']) * 100;
                $sign = $diff >= 0 ? '+' : '';
                $yieldCompare = $sign . number_format($diff, 2) . ' kg (' . $sign . number_format($pct, 1) . '%)';
            }

            $seasonHtml = '
            <table cellpadding="6" cellspacing="0" border="1" style="width:100%; border-color:#bbf7d0; font-size:9pt;">
                <tr style="background-color:#ecfdf5;">
                    <td width="25%"><b>' . pdfEsc($t['total_yield']) . '</b><br/><span style="font-size:11pt; color:#047857;"><b>' . pdfDnoNum($season['total_yield_kg'], 2, 'kg') . '</b></span></td>
                    <td width="25%"><b>' . pdfEsc($t['yield_per_ha']) . '</b><br/>' . pdfDnoNum($season['yield_per_ha_kg'], 2, 'kg/ha') . '</td>
                    <td width="25%"><b>' . pdfEsc($t['control_yield']) . '</b><br/>' . pdfDnoNum($season['control_yield_kg'], 2, 'kg') . '</td>
                    <td width="25%"><b>' . pdfEsc($t['yield_vs_control']) . '</b><br/>' . ($yieldCompare === '-' ? '<i style="color:#6b7280;">-</i>' : pdfEsc($yieldCompare)) . '</td>
                </tr>
                <tr>
                    <td><b>' . pdfEsc($t['season_start']) . ':</b> ' . pdfDno($season['season_start_date']) . '</td>
                    <td><b>' . pdfEsc($t['harvest_date']) . ':</b> ' . pdfDno($season['harvest_date']) . '</td>
                    <td><b>' . pdfEsc($t['sprays_completed']) . ':</b> ' . pdfEsc($sprayProgressText) . '</td>
                    <td><b>' . pdfEsc($t['status']) . ':</b> ' . pdfEsc($statusLabel($season['status'] ?? 'ongoing', 'ongoing')) . '</td>
                </tr>
                <tr>
                    <td colspan="4"><b>' . pdfEsc($t['season_notes']) . ':</b> ' . pdfDno($season['notes'], true) . '</td>
                </tr>
            </table>';
            $pdf->writeHTML($seasonHtml, true, false, true, false, '');
            $pdf->Ln(3);

            // 5 Scheduled Sprays (+ Optional 6th) Summary Table
            $pdf->writeHTML('<h4 style="color:#1f2937; font-size:10.5pt;">' . pdfEsc($t['spray_log_heading']) . '</h4>', true, false, true, false, '');
            $sprayRows = '';
            foreach ($season['sprays'] as $sp) {
                $spNum = (int) $sp['spray_number'];
                $sprayLabel = '#' . $spNum . ($spNum === 6 ? ' <span style="font-size:6.5pt; color:#6b7280;">(' . pdfEsc($t['opt_short']) . ')</span>' : '');
                $rowBg = $spNum === 6 ? ' style="background-color:#f9fafb;"' : '';
                $dasText = ($sp['days_after_sowing'] !== null && $sp['days_after_sowing'] !== '') ? pdfEsc($sp['days_after_sowing'] . ' d') : '<i style="color:#6b7280;">-</i>';
                $sprayRows .= '
                <tr' . $rowBg . '>
                    <td width="10%" align="center"><b>' . $sprayLabel . '</b></td>
                    <td width="11%">' . pdfEsc($statusLabel($sp['status'] ?? 'pending', 'pending')) . '</td>
                    <td width="12%">' . pdfDno($sp['scheduled_date']) . '</td>
                    <td width="12%">' . pdfDno($sp['actual_date']) . '</td>
                    <td width="7%">' . $dasText . '</td>
                    <td width="16%">' . pdfDno($sp['product_used']) . '</td>
                    <td width="12%">' . pdfDno($sp['dosage']) . '</td>
                    <td width="20%">' . pdfDno($sp['remarks']) . '</td>
                </tr>';
            }

            $spraysTable = '
            <table cellpadding="4" cellspacing="0" border="1" style="width:100%; border-color:#d1d5db; font-size:7.6pt;">
                <tr style="background-color:#f3f4f6; font-weight:bold;">
                    <th width="10%" align="center">' . pdfEsc($t['spray']) . '</th>
                    <th width="11%">' . pdfEsc($t['status']) . '</th>
                    <th width="12%">' . pdfEsc($t['scheduled']) . '</th>
                    <th width="12%">' . pdfEsc($t['actual_date']) . '</th>
                    <th width="7%">' . pdfEsc($t['das']) . '</th>
                    <th width="16%">' . pdfEsc($t['product']) . '</th>
                    <th width="12%">' . pdfEsc($t['dosage']) . '</th>
                    <th width="20%">' . pdfEsc($t['remarks']) . '</th>
                </tr>
                ' . $sprayRows . '
            </table>';
            $pdf->writeHTML($spraysTable, true, false, true, false, '');
            $pdf->Ln(3);

            // Per-Spray Galleries (1..5 + Optional 6)
            $pdf->writeHTML('<h4 style="color:#1f2937; font-size:10.5pt;">' . pdfEsc($t['per_spray_galleries']) . ' (' . pdfEsc($seasonTitle) . ')</h4>', true, false, true, false, '');

            foreach ($season['sprays'] as $sp) {
                $sprayNum = (int) $sp['spray_number'];
                $photos = $sp['photos'] ?? [];
                $galleryHeadingTemplate = $sprayNum === 6 ? $t['spray_gallery_opt'] : $t['spray_gallery'];
                $galleryHeading = str_replace('{num}', (string) $sprayNum, $galleryHeadingTemplate);

                $pdf->SetFont('helvetica', 'B', 9.5);
                $pdf->SetTextColor(6, 95, 70);
                $pdf->Cell(0, 6, $galleryHeading . ' (' . count($photos) . ' ' . $t['photo_unit'] . ')', 0, 1, 'L');
                $pdf->SetTextColor(0, 0, 0);
                $pdf->SetFont('helvetica', '', 8.5);

                if (empty($photos)) {
                    $pdf->SetTextColor(120, 120, 120);
                    $pdf->SetFont('helvetica', 'I', 8.5);
                    $pdf->Cell(0, 6, '-', 0, 1, 'L');
                    $pdf->SetTextColor(0, 0, 0);
                    $pdf->SetFont('helvetica', '', 8.5);
                    $pdf->Ln(1);
                    continue;
                }

                renderPdfPhotoGrid($pdf, $photos, 2, $tempFiles, false, $t);
                $pdf->Ln(2);
            }

            // Full Season Gallery (all photos from sprays)
            $fullGallery = $season['full_gallery'] ?? [];
            $pdf->AddPage();
            $pdf->writeHTML('<h3 style="color:#065f46; font-size:12pt; border-bottom:1px solid #10b981; padding-bottom:3px;">' . pdfEsc($t['full_season_gallery']) . ' — ' . pdfEsc($seasonTitle) . ' (' . count($fullGallery) . ' ' . pdfEsc($t['photo_unit']) . ')</h3>', true, false, true, false, '');

            if (empty($fullGallery)) {
                $pdf->writeHTML('<p style="color:#6b7280; font-style:italic;">-</p>', true, false, true, false, '');
            } else {
                renderPdfPhotoGrid($pdf, $fullGallery, 3, $tempFiles, true, $t);
            }

            if ($sectionIdx - 1 < count($seasons)) {
                $pdf->AddPage();
            }
            $sectionIdx++;
        }
    }

    $safeFilename = preg_replace('/[^A-Za-z0-9_-]+/', '_', $trial['plot_number'] ?: $trial['trial_name'] ?: ('trial_' . $trialId));
    $safeFilename = trim($safeFilename, '_') ?: ('trial_' . $trialId);
    $filename = $t['file_prefix'] . $safeFilename . '_' . date('Ymd') . '.pdf';

    // Output PDF binary
    header('Content-Type: application/pdf');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    $pdf->showDataNote = true;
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
    if ($v === '' || in_array(strtolower($v), ['no data', 'data not obtain', 'data not obtained'], true)) {
        return '<i style="color:#6b7280;">-</i>';
    }
    $esc = pdfEsc($v);
    return $nl2br ? nl2br($esc) : $esc;
}

function pdfDnoNum($value, int $decimals = 2, string $unit = ''): string
{
    if ($value === null || $value === '' || !is_numeric($value)) {
        return '<i style="color:#6b7280;">-</i>';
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

function renderPdfPhotoGrid(TCPDF $pdf, array $photos, int $cols, array &$tempFiles, bool $showSprayBadge = false, array $t = []): void
{
    $marginX = 12;
    $pageUsableWidth = 210 - ($marginX * 2); // A4 width = 210mm
    $gap = 4;
    $cellWidth = ($pageUsableWidth - ($gap * ($cols - 1))) / $cols;
    $imgHeight = $cols === 2 ? 52 : 38;
    $captionHeight = $showSprayBadge ? 14 : 11;
    $rowHeight = $imgHeight + $captionHeight + 4;

    $sprayWord = $t['spray'] ?? 'Spray';
    $dateWord = $t['date'] ?? 'Date';
    $optWord = $t['opt_short'] ?? 'Opt';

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
                    $pdf->MultiCell($cellWidth - 4, 5, '-', 0, 'C');
                }
            } else {
                $pdf->SetXY($x + 2, $startY + ($imgHeight / 2) - 4);
                $pdf->SetFont('helvetica', 'I', 7.5);
                $pdf->SetTextColor(120, 120, 120);
                $pdf->MultiCell($cellWidth - 4, 5, '-', 0, 'C');
            }

            $pdf->SetTextColor(31, 41, 55);
            $pdf->SetFont('helvetica', '', 7);
            $labelLines = [];
            if ($showSprayBadge) {
                $spNum = (int) $photo['spray_number'];
                $labelLines[] = $sprayWord . ' #' . $spNum . ($spNum === 6 ? ' (' . $optWord . ')' : '');
            }
            $caption = trim((string) ($photo['caption'] ?? ''));
            $dateTaken = trim((string) ($photo['taken_at'] ?? ''));
            $labelLines[] = ($caption !== '' ? $caption : '-');
            $labelLines[] = $dateWord . ': ' . ($dateTaken !== '' ? $dateTaken : '-');

            $pdf->SetXY($x + 1.5, $startY + $imgHeight + 0.5);
            $pdf->MultiCell($cellWidth - 3, 3.3, implode("\n", $labelLines), 0, 'L', false, 1, '', '', true, 0, false, true, $captionHeight - 1, 'T');
        }

        $pdf->SetY($startY + $rowHeight);
    }
}
