<?php
/**
 * WebSocket Server for Real-time Analytics Updates
 * 
 * Installation:
 * composer require cboden/ratchet
 * 
 * Run server:
 * php websocket_server.php
 * 
 * Keep running with supervisor or systemd
 */

require_once __DIR__ . '/../../vendor/autoload.php';

use Ratchet\Server\IoServer;
use Ratchet\Http\HttpServer;
use Ratchet\WebSocket\WsServer;
use Ratchet\MessageComponentInterface;
use Ratchet\ConnectionInterface;

class AnalyticsServer implements MessageComponentInterface {
    protected $clients;
    protected $userConnections;
    
    public function __construct() {
        $this->clients = new \SplObjectStorage;
        $this->userConnections = [];
        
        echo "✅ WebSocket Server Started\n";
        echo "📡 Listening on ws://0.0.0.0:8080\n\n";
    }

    public function onOpen(ConnectionInterface $conn) {
        // New connection
        $this->clients->attach($conn);
        
        echo "🔗 New connection: {$conn->resourceId}\n";
        echo "👥 Total connections: " . count($this->clients) . "\n";
        
        // Send welcome message
        $conn->send(json_encode([
            'type' => 'connected',
            'message' => 'Connected to Paddy Guard Analytics Stream',
            'timestamp' => time()
        ]));
    }

    public function onMessage(ConnectionInterface $from, $msg) {
        $data = json_decode($msg, true);
        
        if (!$data) {
            return;
        }
        
        echo "📨 Message from {$from->resourceId}: {$data['type']}\n";
        
        switch ($data['type']) {
            case 'authenticate':
                $this->handleAuthentication($from, $data);
                break;
                
            case 'subscribe':
                $this->handleSubscribe($from, $data);
                break;
                
            case 'unsubscribe':
                $this->handleUnsubscribe($from, $data);
                break;
                
            case 'ping':
                $from->send(json_encode(['type' => 'pong', 'timestamp' => time()]));
                break;
        }
    }

    public function onClose(ConnectionInterface $conn) {
        // Remove connection
        $this->clients->detach($conn);
        
        // Remove from user connections
        foreach ($this->userConnections as $userId => $connections) {
            if (($key = array_search($conn, $connections)) !== false) {
                unset($this->userConnections[$userId][$key]);
                if (empty($this->userConnections[$userId])) {
                    unset($this->userConnections[$userId]);
                }
            }
        }
        
        echo "❌ Connection closed: {$conn->resourceId}\n";
        echo "👥 Total connections: " . count($this->clients) . "\n";
    }

    public function onError(ConnectionInterface $conn, \Exception $e) {
        echo "⚠️ Error: {$e->getMessage()}\n";
        $conn->close();
    }
    
    private function handleAuthentication($conn, $data) {
        if (!isset($data['token'])) {
            $conn->send(json_encode([
                'type' => 'auth_failed',
                'message' => 'No token provided'
            ]));
            return;
        }
        
        // Verify token
        $decoded = json_decode(base64_decode($data['token']), true);
        
        if (!$decoded || !isset($decoded['user_id'])) {
            $conn->send(json_encode([
                'type' => 'auth_failed',
                'message' => 'Invalid token'
            ]));
            return;
        }
        
        // Store user connection
        $userId = $decoded['user_id'];
        if (!isset($this->userConnections[$userId])) {
            $this->userConnections[$userId] = [];
        }
        $this->userConnections[$userId][] = $conn;
        
        // Store user data on connection
        $conn->userId = $userId;
        $conn->role = $decoded['role'];
        
        $conn->send(json_encode([
            'type' => 'authenticated',
            'user_id' => $userId,
            'role' => $decoded['role']
        ]));
        
        echo "✅ Authenticated: User {$userId} ({$decoded['role']})\n";
    }
    
    private function handleSubscribe($conn, $data) {
        $channel = $data['channel'] ?? null;
        
        if (!$channel) {
            return;
        }
        
        if (!isset($conn->subscriptions)) {
            $conn->subscriptions = [];
        }
        
        $conn->subscriptions[] = $channel;
        
        $conn->send(json_encode([
            'type' => 'subscribed',
            'channel' => $channel
        ]));
        
        echo "📺 User {$conn->userId} subscribed to: {$channel}\n";
    }
    
    private function handleUnsubscribe($conn, $data) {
        $channel = $data['channel'] ?? null;
        
        if (!$channel || !isset($conn->subscriptions)) {
            return;
        }
        
        $key = array_search($channel, $conn->subscriptions);
        if ($key !== false) {
            unset($conn->subscriptions[$key]);
        }
        
        echo "📴 User {$conn->userId} unsubscribed from: {$channel}\n";
    }
    
    /**
     * Broadcast update to all authenticated clients
     */
    public function broadcastUpdate($type, $data, $channel = 'analytics') {
        $message = json_encode([
            'type' => $type,
            'channel' => $channel,
            'data' => $data,
            'timestamp' => time()
        ]);
        
        foreach ($this->clients as $client) {
            // Only send to authenticated users subscribed to channel
            if (isset($client->userId) && 
                isset($client->subscriptions) && 
                in_array($channel, $client->subscriptions)) {
                $client->send($message);
            }
        }
        
        echo "📢 Broadcast: {$type} to {$channel} channel\n";
    }
}

// Create server instance
$server = IoServer::factory(
    new HttpServer(
        new WsServer(
            new AnalyticsServer()
        )
    ),
    8080,
    '0.0.0.0'
);

// Run server
$server->run();