<?php
declare(strict_types=1);

function db(): PDO
{
    $host = getenv('TASKSTREAM_DB_HOST') ?: '127.0.0.1';
    $port = getenv('TASKSTREAM_DB_PORT') ?: '3306';
    $name = getenv('TASKSTREAM_DB_NAME') ?: 'kanban_db';
    $user = getenv('TASKSTREAM_DB_USER') ?: 'root';
    $password = getenv('TASKSTREAM_DB_PASSWORD');
    return new PDO(
        "mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4",
        $user,
        $password === false ? '' : $password,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
    );
}
