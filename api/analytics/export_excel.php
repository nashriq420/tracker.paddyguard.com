<?php
header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
header('Access-Control-Allow-Origin: http://localhost:8080');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

// Note: Install PhpSpreadsheet for production
// composer require phpoffice/phpspreadsheet

require_once(__DIR__ . '/../../vendor/autoload.php');

use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Color;

$host = "localhost";
$db_name = "paddygua_tracker";
$username = "root";
$password = "";

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch(PDOException $e) {
    die(json_encode(["error" => "Connection failed"]));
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

// Get parameters
$input = file_get_contents("php://input");
$data = json_decode($input, true);

$year = $data['year'] ?? date('Y');
$region = $data['region'] ?? 'all';
$role = $decoded['role'];

// Check if PhpSpreadsheet is available
if (class_exists('PhpOffice\PhpSpreadsheet\Spreadsheet')) {
    generateExcelWithPhpSpreadsheet($conn, $decoded, $year, $region, $role);
} else {
    // Fallback to CSV
    generateCSVFallback($conn, $decoded, $year, $region, $role);
}

function generateExcelWithPhpSpreadsheet($conn, $decoded, $year, $region, $role) {
    // Fetch analytics data
    require_once(__DIR__ . '/export_pdf.php');
    $analytics = fetchAnalyticsData($conn, $decoded, $year, $region, $role);
    
    // Create new Spreadsheet
    $spreadsheet = new Spreadsheet();
    
    // ===== OVERVIEW SHEET =====
    $sheet = $spreadsheet->getActiveSheet();
    $sheet->setTitle('Overview');
    
    // Title
    $sheet->setCellValue('A1', '🌾 Paddy Guard Analytics Report');
    $sheet->mergeCells('A1:F1');
    $sheet->getStyle('A1')->getFont()->setSize(20)->setBold(true);
    $sheet->getStyle('A1')->getFill()
        ->setFillType(Fill::FILL_SOLID)
        ->getStartColor()->setRGB('10b981');
    $sheet->getStyle('A1')->getFont()->getColor()->setRGB('FFFFFF');
    $sheet->getStyle('A1')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
    $sheet->getRowDimension(1)->setRowHeight(40);
    
    // Metadata
    $sheet->setCellValue('A2', 'Generated: ' . date('F d, Y H:i:s'));
    $sheet->setCellValue('A3', 'Period: ' . $year);
    $sheet->setCellValue('A4', 'Region: ' . ($region === 'all' ? 'All Regions' : $region));
    $sheet->mergeCells('A2:F2');
    $sheet->mergeCells('A3:F3');
    $sheet->mergeCells('A4:F4');
    
    // Overview metrics header
    $sheet->setCellValue('A6', 'Overview Metrics');
    $sheet->mergeCells('A6:B6');
    $sheet->getStyle('A6')->getFont()->setSize(14)->setBold(true);
    $sheet->getStyle('A6')->getFill()
        ->setFillType(Fill::FILL_SOLID)
        ->getStartColor()->setRGB('f3f4f6');
    
    // Overview data
    $row = 7;
    $overview = $analytics['overview'];
    $overviewData = [
        ['Total Plots', number_format($overview['total_plots'])],
        ['Plots with Yield Data', number_format($overview['plots_with_yield'])],
        ['Average Yield', number_format($overview['average_yield']) . ' kg'],
        ['Yield Growth', $overview['yield_growth'] . '%'],
        ['Top Performing Region', $overview['top_region']],
        ['Average Efficiency', $overview['efficiency'] . '%']
    ];
    
    foreach ($overviewData as $item) {
        $sheet->setCellValue("A$row", $item[0]);
        $sheet->setCellValue("B$row", $item[1]);
        $sheet->getStyle("B$row")->getFont()->setBold(true);
        $row++;
    }
    
    // Style the overview table
    $sheet->getStyle("A7:B" . ($row - 1))->applyFromArray([
        'borders' => [
            'allBorders' => [
                'borderStyle' => Border::BORDER_THIN,
                'color' => ['rgb' => 'e5e7eb']
            ]
        ]
    ]);
    
    // Column widths
    $sheet->getColumnDimension('A')->setWidth(25);
    $sheet->getColumnDimension('B')->setWidth(25);
    
    // ===== REGIONAL PERFORMANCE SHEET =====
    $sheet = $spreadsheet->createSheet();
    $sheet->setTitle('Regional Performance');
    
    // Header
    $sheet->setCellValue('A1', 'Regional Performance Analysis');
    $sheet->mergeCells('A1:F1');
    $sheet->getStyle('A1')->getFont()->setSize(16)->setBold(true);
    $sheet->getStyle('A1')->getFill()
        ->setFillType(Fill::FILL_SOLID)
        ->getStartColor()->setRGB('3b82f6');
    $sheet->getStyle('A1')->getFont()->getColor()->setRGB('FFFFFF');
    $sheet->getStyle('A1')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
    $sheet->getRowDimension(1)->setRowHeight(30);
    
    // Column headers
    $headers = ['Region', 'Season 1 (kg)', 'Season 2 (kg)', 'Improvement (%)', 'Efficiency (%)', 'Plot Count'];
    $col = 'A';
    foreach ($headers as $header) {
        $sheet->setCellValue($col . '3', $header);
        $sheet->getStyle($col . '3')->getFont()->setBold(true);
        $sheet->getStyle($col . '3')->getFill()
            ->setFillType(Fill::FILL_SOLID)
            ->getStartColor()->setRGB('10b981');
        $sheet->getStyle($col . '3')->getFont()->getColor()->setRGB('FFFFFF');
        $sheet->getStyle($col . '3')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $col++;
    }
    
    // Data
    $row = 4;
    foreach ($analytics['region_performance'] as $region) {
        $sheet->setCellValue("A$row", $region['region']);
        $sheet->setCellValue("B$row", number_format($region['s1']));
        $sheet->setCellValue("C$row", number_format($region['s2']));
        $sheet->setCellValue("D$row", '+' . $region['improvement'] . '%');
        $sheet->setCellValue("E$row", $region['efficiency'] . '%');
        $sheet->setCellValue("F$row", $region['plot_count']);
        
        // Center align numeric columns
        $sheet->getStyle("B$row:F$row")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        
        // Color improvement
        if ($region['improvement'] > 15) {
            $sheet->getStyle("D$row")->getFont()->getColor()->setRGB('10b981');
            $sheet->getStyle("D$row")->getFont()->setBold(true);
        }
        
        $row++;
    }
    
    // Borders
    $sheet->getStyle("A3:F" . ($row - 1))->applyFromArray([
        'borders' => [
            'allBorders' => [
                'borderStyle' => Border::BORDER_THIN,
                'color' => ['rgb' => 'e5e7eb']
            ]
        ]
    ]);
    
    // Column widths
    foreach (range('A', 'F') as $col) {
        $sheet->getColumnDimension($col)->setAutoSize(true);
    }
    
    // ===== TOP PERFORMERS SHEET =====
    $sheet = $spreadsheet->createSheet();
    $sheet->setTitle('Top Performers');
    
    // Header
    $sheet->setCellValue('A1', '🏆 Top Performers - ' . $year);
    $sheet->mergeCells('A1:F1');
    $sheet->getStyle('A1')->getFont()->setSize(16)->setBold(true);
    $sheet->getStyle('A1')->getFill()
        ->setFillType(Fill::FILL_SOLID)
        ->getStartColor()->setRGB('f59e0b');
    $sheet->getStyle('A1')->getFont()->getColor()->setRGB('FFFFFF');
    $sheet->getStyle('A1')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
    
    // Column headers
    $headers = ['Rank', 'Farmer Name', 'Plot Lot', 'Location', 'Yield (kg)', 'Improvement (%)'];
    $col = 'A';
    foreach ($headers as $header) {
        $sheet->setCellValue($col . '3', $header);
        $sheet->getStyle($col . '3')->getFont()->setBold(true);
        $sheet->getStyle($col . '3')->getFill()
            ->setFillType(Fill::FILL_SOLID)
            ->getStartColor()->setRGB('fbbf24');
        $sheet->getStyle($col . '3')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
        $col++;
    }
    
    // Data
    $row = 4;
    foreach ($analytics['top_performers'] as $performer) {
        $sheet->setCellValue("A$row", $performer['rank']);
        $sheet->setCellValue("B$row", $performer['farmer']);
        $sheet->setCellValue("C$row", $performer['plot']);
        $sheet->setCellValue("D$row", $performer['location']);
        $sheet->setCellValue("E$row", number_format($performer['yield']));
        $sheet->setCellValue("F$row", '+' . $performer['improvement'] . '%');
        
        // Highlight top 3
        if ($performer['rank'] <= 3) {
            $color = $performer['rank'] == 1 ? 'fef3c7' : ($performer['rank'] == 2 ? 'f3f4f6' : 'fed7aa');
            $sheet->getStyle("A$row:F$row")->getFill()
                ->setFillType(Fill::FILL_SOLID)
                ->getStartColor()->setRGB($color);
            $sheet->getStyle("A$row:F$row")->getFont()->setBold(true);
        }
        
        $row++;
    }
    
    // Borders
    $sheet->getStyle("A3:F" . ($row - 1))->applyFromArray([
        'borders' => [
            'allBorders' => [
                'borderStyle' => Border::BORDER_THIN,
                'color' => ['rgb' => 'e5e7eb']
            ]
        ]
    ]);
    
    // Column widths
    foreach (range('A', 'F') as $col) {
        $sheet->getColumnDimension($col)->setAutoSize(true);
    }
    
    // ===== DISTRIBUTION SHEET =====
    $sheet = $spreadsheet->createSheet();
    $sheet->setTitle('Yield Distribution');
    
    // Header
    $sheet->setCellValue('A1', 'Yield Distribution Analysis');
    $sheet->mergeCells('A1:C1');
    $sheet->getStyle('A1')->getFont()->setSize(16)->setBold(true);
    $sheet->getStyle('A1')->getFill()
        ->setFillType(Fill::FILL_SOLID)
        ->getStartColor()->setRGB('8b5cf6');
    $sheet->getStyle('A1')->getFont()->getColor()->setRGB('FFFFFF');
    $sheet->getStyle('A1')->getAlignment()->setHorizontal(Alignment::HORIZONTAL_CENTER);
    
    // Headers
    $sheet->setCellValue('A3', 'Yield Range');
    $sheet->setCellValue('B3', 'Number of Plots');
    $sheet->setCellValue('C3', 'Percentage');
    $sheet->getStyle('A3:C3')->getFont()->setBold(true);
    $sheet->getStyle('A3:C3')->getFill()
        ->setFillType(Fill::FILL_SOLID)
        ->getStartColor()->setRGB('c4b5fd');
    
    // Data
    $row = 4;
    foreach ($analytics['distribution'] as $dist) {
        $sheet->setCellValue("A$row", $dist['range']);
        $sheet->setCellValue("B$row", number_format($dist['count']));
        $sheet->setCellValue("C$row", $dist['percentage'] . '%');
        
        // Progress bar effect using fill
        $percentage = $dist['percentage'];
        if ($percentage > 30) {
            $sheet->getStyle("C$row")->getFill()
                ->setFillType(Fill::FILL_SOLID)
                ->getStartColor()->setRGB('d1fae5');
        }
        
        $row++;
    }
    
    // Borders
    $sheet->getStyle("A3:C" . ($row - 1))->applyFromArray([
        'borders' => [
            'allBorders' => [
                'borderStyle' => Border::BORDER_THIN,
                'color' => ['rgb' => 'e5e7eb']
            ]
        ]
    ]);
    
    // Column widths
    $sheet->getColumnDimension('A')->setWidth(20);
    $sheet->getColumnDimension('B')->setWidth(20);
    $sheet->getColumnDimension('C')->setWidth(15);
    
    // Set first sheet as active
    $spreadsheet->setActiveSheetIndex(0);
    
    // Save to file
    $filename = 'paddy_analytics_' . $year . '_' . time() . '.xlsx';
    
    header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    header('Content-Disposition: attachment;filename="' . $filename . '"');
    header('Cache-Control: max-age=0');
    
    $writer = new Xlsx($spreadsheet);
    $writer->save('php://output');
    exit;
}

function generateCSVFallback($conn, $decoded, $year, $region, $role) {
    header('Content-Type: application/json');
    echo json_encode([
        'success' => false,
        'message' => 'PhpSpreadsheet library not installed. Please install: composer require phpoffice/phpspreadsheet',
        'csv_fallback' => true
    ]);
}
?>