<?php
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if (!file_exists(__DIR__ . '/../../vendor/autoload.php')) {
    http_response_code(500);
    die(json_encode(["error" => "Server Error: 'vendor' directory missing. Please upload the vendor folder."]));
}
require_once __DIR__ . '/../../vendor/autoload.php';

use Dotenv\Dotenv;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;

// Load environment variables
$dotenv = Dotenv::createImmutable(__DIR__ . '/../../');
$dotenv->safeLoad();

class Database
{
    private $host;
    private $db_name;
    private $username;
    private $password;
    public $conn;

    public function __construct()
    {
        $this->host = $_ENV['DB_HOST'] ?? 'localhost';
        $this->db_name = $_ENV['DB_NAME'] ?? 'paddygua_tracker';
        $this->username = $_ENV['DB_USER'] ?? 'root';
        $this->password = $_ENV['DB_PASS'] ?? '';
    }

    public function getConnection()
    {
        $this->conn = null;
        try {
            $this->conn = new PDO(
                "mysql:host=" . $this->host . ";dbname=" . $this->db_name,
                $this->username,
                $this->password
            );
            $this->conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            $this->conn->exec("set names utf8mb4");
        } catch (PDOException $e) {
            error_log("Database connection failed: " . $e->getMessage());
            http_response_code(500);
            echo json_encode(["error" => "Database connection failed"]);
        }
        return $this->conn;
    }
}

function verifyToken()
{
    $authHeader = null;

    // Check various server variables first (most reliable)
    if (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    } elseif (function_exists('getallheaders')) {
        $headers = getallheaders();
        // Handle case-insensitivity
        $headers = array_change_key_case($headers, CASE_LOWER);
        $authHeader = $headers['authorization'] ?? null;
    }

    if (!$authHeader) {
        http_response_code(401);
        echo json_encode(["error" => "No token provided"]);
        exit();
    }

    $token = str_replace('Bearer ', '', $authHeader);

    try {
        $secret = $_ENV['JWT_SECRET'] ?? 'default_secret_please_change';
        $decoded = JWT::decode($token, new Key($secret, 'HS256'));

        // Convert object to array for backward compatibility with existing code
        return (array) $decoded;
    } catch (Exception $e) {
        http_response_code(401);
        error_log("Token verification failed: " . $e->getMessage());
        echo json_encode(["error" => "Invalid token"]);
        exit();
    }
}
?>
