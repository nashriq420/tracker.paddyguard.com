<?php
$url = 'http://tracker.paddyguard.com.test/api/auth/login.php';
$data = ['phone' => '1234567890', 'password' => 'wrongpassword'];

$options = [
    'http' => [
        'header' => "Content-type: application/json\r\n",
        'method' => 'POST',
        'content' => json_encode($data),
        'ignore_errors' => true
    ]
];

$context = stream_context_create($options);
echo "Sending request to $url...\n";
$result = file_get_contents($url, false, $context);

if ($result === FALSE) {
    echo "Error connecting to URL.\n";
} else {
    echo "Response:\n";
    echo $result . "\n";

    // Check if valid JSON
    $json = json_decode($result);
    if ($json === null && json_last_error() !== JSON_ERROR_NONE) {
        echo "FAIL: Response is NOT valid JSON.\n";
    } else {
        echo "PASS: Response is valid JSON.\n";
        if (isset($json->error)) {
            echo "Error from API: " . $json->error . "\n";
        }
    }
}
?>