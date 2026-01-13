<?php
header('Content-Type: application/pdf');
header('Access-Control-Allow-Origin: http://localhost:8080');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

// Note: This uses basic PHP PDF generation. For production, install TCPDF or FPDF
// composer require tecnickcom/tcpdf

require_once(__DIR__ . '/../../vendor/autoload.php');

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

// Check if TCPDF is available
if (class_exists('TCPDF')) {
    generatePDFWithTCPDF($conn, $decoded, $year, $region, $role);
} else {
    // Fallback: Generate simple PDF without library
    generateSimplePDF($conn, $decoded, $year, $region, $role);
}

function generatePDFWithTCPDF($conn, $decoded, $year, $region, $role) {
    // Fetch analytics data
    $analytics = fetchAnalyticsData($conn, $decoded, $year, $region, $role);
    
    // Create PDF
    $pdf = new TCPDF(PDF_PAGE_ORIENTATION, PDF_UNIT, PDF_PAGE_FORMAT, true, 'UTF-8', false);
    
    // Set document information
    $pdf->SetCreator('Paddy Guard System');
    $pdf->SetAuthor('Paddy Guard Analytics');
    $pdf->SetTitle('Analytics Report - ' . $year);
    $pdf->SetSubject('Yield Analytics Report');
    
    // Remove default header/footer
    $pdf->setPrintHeader(false);
    $pdf->setPrintFooter(false);
    
    // Set margins
    $pdf->SetMargins(15, 15, 15);
    $pdf->SetAutoPageBreak(TRUE, 15);
    
    // Add a page
    $pdf->AddPage();
    
    // Set font
    $pdf->SetFont('helvetica', '', 12);
    
    // Title
    $pdf->SetFont('helvetica', 'B', 24);
    $pdf->SetTextColor(16, 185, 129);
    $pdf->Cell(0, 15, 'Paddy Guard Analytics Report', 0, 1, 'C');
    
    // Subtitle
    $pdf->SetFont('helvetica', '', 12);
    $pdf->SetTextColor(107, 114, 128);
    $pdf->Cell(0, 8, 'Generated: ' . date('F d, Y H:i:s'), 0, 1, 'C');
    $pdf->Cell(0, 8, 'Period: ' . $year . ' | Region: ' . ($region === 'all' ? 'All Regions' : $region), 0, 1, 'C');
    $pdf->Ln(10);
    
    // Overview Section
    $pdf->SetFont('helvetica', 'B', 16);
    $pdf->SetTextColor(55, 65, 81);
    $pdf->Cell(0, 10, 'Overview Metrics', 0, 1, 'L');
    $pdf->Ln(2);
    
    // Overview table
    $pdf->SetFont('helvetica', '', 11);
    $pdf->SetFillColor(243, 244, 246);
    
    $overview = $analytics['overview'];
    $metrics = [
        ['Total Plots', number_format($overview['total_plots'])],
        ['Plots with Yield Data', number_format($overview['plots_with_yield'])],
        ['Average Yield', number_format($overview['average_yield']) . ' kg'],
        ['Yield Growth', $overview['yield_growth'] . '%'],
        ['Top Performing Region', $overview['top_region']],
        ['Average Efficiency', $overview['efficiency'] . '%']
    ];
    
    foreach ($metrics as $metric) {
        $pdf->Cell(90, 8, $metric[0], 1, 0, 'L', true);
        $pdf->SetFont('helvetica', 'B', 11);
        $pdf->Cell(0, 8, $metric[1], 1, 1, 'R');
        $pdf->SetFont('helvetica', '', 11);
    }
    
    $pdf->Ln(10);
    
    // Regional Performance
    $pdf->SetFont('helvetica', 'B', 16);
    $pdf->Cell(0, 10, 'Regional Performance', 0, 1, 'L');
    $pdf->Ln(2);
    
    $pdf->SetFont('helvetica', 'B', 10);
    $pdf->SetFillColor(16, 185, 129);
    $pdf->SetTextColor(255, 255, 255);
    
    $pdf->Cell(50, 8, 'Region', 1, 0, 'L', true);
    $pdf->Cell(30, 8, 'Season 1', 1, 0, 'C', true);
    $pdf->Cell(30, 8, 'Season 2', 1, 0, 'C', true);
    $pdf->Cell(35, 8, 'Improvement', 1, 0, 'C', true);
    $pdf->Cell(35, 8, 'Efficiency', 1, 1, 'C', true);
    
    $pdf->SetTextColor(55, 65, 81);
    $pdf->SetFont('helvetica', '', 9);
    
    foreach ($analytics['region_performance'] as $region) {
        $pdf->Cell(50, 7, $region['region'], 1, 0, 'L');
        $pdf->Cell(30, 7, number_format($region['s1']) . ' kg', 1, 0, 'C');
        $pdf->Cell(30, 7, number_format($region['s2']) . ' kg', 1, 0, 'C');
        $pdf->Cell(35, 7, '+' . $region['improvement'] . '%', 1, 0, 'C');
        $pdf->Cell(35, 7, $region['efficiency'] . '%', 1, 1, 'C');
    }
    
    // Add new page for top performers
    $pdf->AddPage();
    
    // Top Performers
    $pdf->SetFont('helvetica', 'B', 16);
    $pdf->SetTextColor(55, 65, 81);
    $pdf->Cell(0, 10, 'Top 10 Performers', 0, 1, 'L');
    $pdf->Ln(2);
    
    $pdf->SetFont('helvetica', 'B', 9);
    $pdf->SetFillColor(245, 158, 11);
    $pdf->SetTextColor(255, 255, 255);
    
    $pdf->Cell(12, 8, 'Rank', 1, 0, 'C', true);
    $pdf->Cell(40, 8, 'Farmer', 1, 0, 'L', true);
    $pdf->Cell(30, 8, 'Plot', 1, 0, 'C', true);
    $pdf->Cell(60, 8, 'Location', 1, 0, 'L', true);
    $pdf->Cell(25, 8, 'Yield', 1, 0, 'C', true);
    $pdf->Cell(23, 8, 'Growth', 1, 1, 'C', true);
    
    $pdf->SetTextColor(55, 65, 81);
    $pdf->SetFont('helvetica', '', 8);
    
    foreach ($analytics['top_performers'] as $performer) {
        $pdf->Cell(12, 7, $performer['rank'], 1, 0, 'C');
        $pdf->Cell(40, 7, substr($performer['farmer'], 0, 20), 1, 0, 'L');
        $pdf->Cell(30, 7, $performer['plot'], 1, 0, 'C');
        $pdf->Cell(60, 7, substr($performer['location'], 0, 30), 1, 0, 'L');
        $pdf->Cell(25, 7, number_format($performer['yield']) . ' kg', 1, 0, 'C');
        $pdf->Cell(23, 7, '+' . $performer['improvement'] . '%', 1, 1, 'C');
    }
    
    $pdf->Ln(10);
    
    // Distribution
    $pdf->SetFont('helvetica', 'B', 16);
    $pdf->SetTextColor(55, 65, 81);
    $pdf->Cell(0, 10, 'Yield Distribution', 0, 1, 'L');
    $pdf->Ln(2);
    
    $pdf->SetFont('helvetica', 'B', 10);
    $pdf->SetFillColor(139, 92, 246);
    $pdf->SetTextColor(255, 255, 255);
    
    $pdf->Cell(100, 8, 'Yield Range', 1, 0, 'L', true);
    $pdf->Cell(45, 8, 'Plots', 1, 0, 'C', true);
    $pdf->Cell(45, 8, 'Percentage', 1, 1, 'C', true);
    
    $pdf->SetTextColor(55, 65, 81);
    $pdf->SetFont('helvetica', '', 10);
    
    foreach ($analytics['distribution'] as $dist) {
        $pdf->Cell(100, 7, $dist['range'], 1, 0, 'L');
        $pdf->Cell(45, 7, number_format($dist['count']), 1, 0, 'C');
        $pdf->Cell(45, 7, $dist['percentage'] . '%', 1, 1, 'C');
    }
    
    // Footer
    $pdf->Ln(15);
    $pdf->SetFont('helvetica', 'I', 9);
    $pdf->SetTextColor(156, 163, 175);
    $pdf->Cell(0, 5, 'This report was generated by Paddy Guard Analytics System', 0, 1, 'C');
    $pdf->Cell(0, 5, 'For more information, visit tracker.paddyguard.com', 0, 1, 'C');
    
    // Output PDF
    $filename = 'paddy_analytics_' . $year . '_' . time() . '.pdf';
    $pdf->Output($filename, 'D');
}

function generateSimplePDF($conn, $decoded, $year, $region, $role) {
    // Fallback: Generate CSV-style data that can be converted to PDF client-side
    $analytics = fetchAnalyticsData($conn, $decoded, $year, $region, $role);
    
    header('Content-Type: application/json');
    echo json_encode([
        'success' => false,
        'message' => 'TCPDF library not installed. Please install: composer require tecnickcom/tcpdf',
        'data' => $analytics,
        'csv_fallback' => generateCSVData($analytics, $year, $region)
    ]);
}

function fetchAnalyticsData($conn, $decoded, $year, $region, $role) {
    // Build query with filters
    $whereClause = "WHERE 1=1";
    $params = [];
    
    if ($region !== 'all') {
        $whereClause .= " AND (r.region_name = ? OR r.authority = ? OR p.region = ?)";
        $params[] = $region;
        $params[] = $region;
        $params[] = $region;
    }
    
    if ($role === 'region_manager') {
        $userQuery = "SELECT region FROM users WHERE id = ?";
        $userStmt = $conn->prepare($userQuery);
        $userStmt->execute([$decoded['user_id']]);
        $userData = $userStmt->fetch(PDO::FETCH_ASSOC);
        
        $whereClause .= " AND (r.authority = ? OR p.region = ?)";
        $params[] = $userData['region'];
        $params[] = $userData['region'];
    } elseif ($role === 'farmer') {
        $whereClause .= " AND p.farmer_id = ?";
        $params[] = $decoded['user_id'];
    }
    
    // Get plot data
    $plotQuery = "SELECT 
        p.id, p.plot_lot, p.farmer_id,
        u.name as farmer_name,
        COALESCE(l.location_name, p.location) as location_name,
        COALESCE(r.region_name, p.region) as region_name,
        y1.yield_kg as season1_2024, y2.yield_kg as season2_2024,
        y3.yield_kg as season1_2025, y4.yield_kg as season2_2025,
        y5.yield_kg as season1_2026, y6.yield_kg as season2_2026
        FROM plots p
        LEFT JOIN users u ON p.farmer_id = u.id
        LEFT JOIN locations l ON p.location_id = l.id
        LEFT JOIN cooperations c ON l.cooperation_id = c.id
        LEFT JOIN regions r ON c.region_id = r.id
        LEFT JOIN yields y1 ON p.id = y1.plot_id AND y1.year = 2024 AND y1.season = '1'
        LEFT JOIN yields y2 ON p.id = y2.plot_id AND y2.year = 2024 AND y2.season = '2'
        LEFT JOIN yields y3 ON p.id = y3.plot_id AND y3.year = 2025 AND y3.season = '1'
        LEFT JOIN yields y4 ON p.id = y4.plot_id AND y4.year = 2025 AND y4.season = '2'
        LEFT JOIN yields y5 ON p.id = y5.plot_id AND y5.year = 2026 AND y5.season = '1'
        LEFT JOIN yields y6 ON p.id = y6.plot_id AND y6.year = 2026 AND y6.season = '2'
        $whereClause";
    
    $stmt = $conn->prepare($plotQuery);
    $stmt->execute($params);
    $plots = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Process analytics (reuse function from get_analytics.php)
    require_once(__DIR__ . '/get_analytics.php');
    return processAnalytics($plots, $year);
}

function generateCSVData($analytics, $year, $region) {
    $csv = "Paddy Guard Analytics Report\n";
    $csv .= "Generated: " . date('Y-m-d H:i:s') . "\n";
    $csv .= "Period: $year\n";
    $csv .= "Region: " . ($region === 'all' ? 'All Regions' : $region) . "\n\n";
    
    $csv .= "Overview Metrics\n";
    $csv .= "Total Plots," . $analytics['overview']['total_plots'] . "\n";
    $csv .= "Average Yield," . $analytics['overview']['average_yield'] . " kg\n";
    $csv .= "Yield Growth," . $analytics['overview']['yield_growth'] . "%\n\n";
    
    return $csv;
}
?>