<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

final class ApiError extends RuntimeException {}

function respond(mixed $data, int $status = 200): never
{
    http_response_code($status);
    if ($status !== 204) {
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
    exit;
}

function runApi(array $methods, callable $handler): never
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('Vary: Origin');
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $origins = [
        'http://localhost:4200', 'http://127.0.0.1:4200',
        'http://localhost', 'https://localhost', 'capacitor://localhost'
    ];
    $extra = explode(',', getenv('TASKSTREAM_ORIGINS') ?: '');
    if ($origin !== '' && in_array($origin, array_merge($origins, array_map('trim', $extra)), true)) {
        header("Access-Control-Allow-Origin: $origin");
    }
    $allowed = implode(', ', [...$methods, 'OPTIONS']);
    header("Access-Control-Allow-Methods: $allowed");
    header('Access-Control-Allow-Headers: Authorization, Content-Type, X-Operation-Id');
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    try {
        if ($method === 'OPTIONS') {
            respond(null, 204);
        }
        if (!in_array($method, $methods, true)) {
            header("Allow: $allowed");
            throw new ApiError('Método no permitido.', 405);
        }
        $handler($method);
        respond(null, 204);
    } catch (ApiError $error) {
        respond(['message' => $error->getMessage()], $error->getCode());
    } catch (Throwable $error) {
        error_log(get_class($error) . ': ' . $error->getMessage());
        respond(['message' => 'El servidor no pudo completar la solicitud.'], 500);
    }
}

function readJson(): array
{
    $raw = file_get_contents('php://input', false, null, 0, 400001);
    if ($raw === false || strlen($raw) > 400000) {
        throw new ApiError('La solicitud excede el tamaño permitido.', 413);
    }
    try {
        $document = json_decode($raw, false, 32, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        throw new ApiError('El cuerpo debe contener JSON válido.', 400);
    }
    if (!$document instanceof stdClass) {
        throw new ApiError('Se esperaba un objeto JSON.', 400);
    }
    return (array) $document;
}

function tokenHash(): string
{
    $authorization = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!preg_match('/^Bearer ([a-f0-9]{64})$/iD', $authorization, $match)) {
        throw new ApiError('Inicia sesión para continuar.', 401);
    }
    return hash('sha256', $match[1]);
}

function authenticatedUser(PDO $db): int
{
    $statement = $db->prepare('SELECT usuario_id FROM sesiones_api WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP()');
    $statement->execute([tokenHash()]);
    $user = $statement->fetchColumn();
    if ($user === false) {
        throw new ApiError('La sesión expiró. Vuelve a iniciar sesión.', 401);
    }
    return (int) $user;
}
