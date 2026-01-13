<?php
header('Content-Type: application/json');

echo json_encode([
    "upload_dir_exists" => is_dir('../../uploads/photos/'),
    "upload_dir_writable" => is_writable('../../uploads/photos/'),
    "exif_available" => function_exists('exif_read_data'),
    "upload_max_filesize" => ini_get('upload_max_filesize'),
    "post_max_size" => ini_get('post_max_size')
]);
?>