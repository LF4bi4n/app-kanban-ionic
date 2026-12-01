<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$username = trim($argv[1] ?? '');
$password = rtrim(fgets(STDIN) ?: '', "\r\n");
if (!preg_match('/^[a-zA-Z0-9_.-]{3,50}$/D', $username) || strlen($password) < 10 || strlen($password) > 72) {
    fwrite(STDERR, "Indica un usuario de 3 a 50 caracteres y suministra por stdin una contraseña de 10 a 72 bytes.\n");
    exit(1);
}
try {
    db()->prepare('INSERT INTO usuarios (username, password) VALUES (?, ?)')
        ->execute([$username, password_hash($password, PASSWORD_DEFAULT)]);
    echo "Usuario creado.\n";
} catch (PDOException $error) {
    fwrite(STDERR, (($error->errorInfo[1] ?? null) === 1062 ? 'El usuario ya existe.' : 'No se pudo conectar a la base.') . PHP_EOL);
    exit(1);
}
