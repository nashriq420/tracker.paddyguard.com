<?php
function analytics_cache_dir()
{
    return __DIR__ . '/../../tmp/analytics-cache';
}

function analytics_cache_path($key)
{
    return analytics_cache_dir() . '/' . preg_replace('/[^a-zA-Z0-9_.-]/', '_', $key) . '.json';
}

function read_analytics_cache($key, $ttlSeconds = null)
{
    $path = analytics_cache_path($key);
    if (!is_file($path)) {
        return null;
    }

    if ($ttlSeconds !== null && (time() - filemtime($path)) > $ttlSeconds) {
        return null;
    }

    $content = file_get_contents($path);
    return $content === false ? null : $content;
}

function write_analytics_cache($key, $json)
{
    $dir = analytics_cache_dir();
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }

    file_put_contents(analytics_cache_path($key), $json, LOCK_EX);
}

function clear_analytics_cache()
{
    $dir = analytics_cache_dir();
    if (!is_dir($dir)) {
        return;
    }

    foreach (glob($dir . '/*.json') ?: [] as $file) {
        if (is_file($file)) {
            unlink($file);
        }
    }
}
?>
