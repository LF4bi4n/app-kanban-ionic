<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/http.php';

runApi(['POST', 'DELETE'], function (string $method): void {
    $db = db();
    if ($method === 'DELETE') {
        $db->prepare('DELETE FROM sesiones_api WHERE token_hash = ?')->execute([tokenHash()]);
        return;
    }

    $input = readJson();
    $username = $input['username'] ?? null;
    $password = $input['password'] ?? null;
    if (!is_string($username) || !is_string($password) || $username === '' || $password === ''
        || mb_strlen($username) > 50 || strlen($password) > 1024) {
        throw new ApiError('Ingresa usuario y contraseña válidos.', 422);
    }
    $statement = $db->prepare('SELECT id, username, password FROM usuarios WHERE username = ?');
    $statement->execute([trim($username)]);
    $user = $statement->fetch(PDO::FETCH_ASSOC);
    if (!$user || !password_verify($password, $user['password'])) {
        throw new ApiError('Usuario o contraseña incorrectos.', 401);
    }
    $token = bin2hex(random_bytes(32));
    $db->prepare('DELETE FROM sesiones_api WHERE usuario_id = ? AND expires_at <= UTC_TIMESTAMP()')->execute([$user['id']]);
    $db->prepare('INSERT INTO sesiones_api (token_hash, usuario_id, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL 7 DAY)')
        ->execute([hash('sha256', $token), $user['id']]);
    respond(['user' => ['id' => (int) $user['id'], 'username' => $user['username']], 'token' => $token]);
});
