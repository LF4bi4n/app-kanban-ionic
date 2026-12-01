<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/http.php';

function uuid(mixed $value): string
{
    if (!is_string($value) || !preg_match('/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/D', $value)) {
        throw new ApiError('Identificador inválido.', 422);
    }
    return $value;
}

function textField(array $input, string $field, int $limit): string
{
    $value = $input[$field] ?? '';
    if (!is_string($value) || mb_strlen($value) > $limit) {
        throw new ApiError("El campo $field debe tener como máximo $limit caracteres.", 422);
    }
    return trim($value);
}

function taskFields(array $input): array
{
    $title = textField($input, 'title', 255);
    $column = $input['columna'] ?? '';
    $priority = $input['priority_level'] ?? '';
    if ($title === '' || !in_array($column, ['todo-column', 'inprogress-column', 'review-column', 'done-column'], true)
        || !in_array($priority, ['Low', 'Medium', 'High'], true)) {
        throw new ApiError('Verifica el título, la columna y la prioridad.', 422);
    }
    $date = $input['due_date'] ?? null;
    if ($date !== null && (!is_string($date) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $date)
        || DateTimeImmutable::createFromFormat('!Y-m-d', $date)?->format('Y-m-d') !== $date)) {
        throw new ApiError('La fecha límite debe ser una fecha válida en formato AAAA-MM-DD.', 422);
    }
    return [
        $title, textField($input, 'summary', 255), textField($input, 'details', 10000), $column,
        $priority, ['Low' => 1, 'Medium' => 2, 'High' => 3][$priority], $date,
        textField($input, 'assignee_name', 100),
    ];
}

function taskPhoto(array $input): ?string
{
    $photo = $input['photo'] ?? null;
    if ($photo === null) {
        return null;
    }
    $prefix = 'data:image/jpeg;base64,';
    if (!is_string($photo) || !str_starts_with($photo, $prefix) || strlen($photo) > 245783) {
        throw new ApiError('Adjunta una foto JPEG de hasta 180 KB.', 422);
    }
    $binary = base64_decode(substr($photo, strlen($prefix)), true);
    $image = is_string($binary) && strlen($binary) <= 180 * 1024 ? @getimagesizefromstring($binary) : false;
    if ($image === false || $image[2] !== IMAGETYPE_JPEG || max($image[0], $image[1]) > 1024) {
        throw new ApiError('La foto JPEG debe tener un máximo de 1024 píxeles por lado.', 422);
    }
    return $binary;
}

runApi(['GET', 'POST', 'PUT', 'DELETE'], function (string $method): void {
    $db = db();
    $user = authenticatedUser($db);
    if ($method === 'GET') {
        $rows = $db->query('SELECT t.client_id, t.title, t.summary, t.details, t.columna,
            t.priority_level, t.due_date, t.assignee_name, f.imagen
            FROM tareas t LEFT JOIN fotos_tarea f ON f.tarea_id = t.id ORDER BY t.id DESC')->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$row) {
            $row['photo'] = $row['imagen'] === null ? null : 'data:image/jpeg;base64,' . base64_encode($row['imagen']);
            unset($row['imagen']);
        }
        respond($rows);
    }

    $operation = uuid($_SERVER['HTTP_X_OPERATION_ID'] ?? null);
    $input = $method === 'DELETE' ? [] : readJson();
    $key = uuid($method === 'DELETE' ? ($_GET['client_id'] ?? null) : ($input['client_id'] ?? null));
    $fields = $method === 'DELETE' ? [] : taskFields($input);
    $photo = $method === 'DELETE' ? null : taskPhoto($input);
    $db->beginTransaction();
    try {
        $receipt = $db->prepare('INSERT IGNORE INTO operaciones_sync (usuario_id, operacion_id) VALUES (?, ?)');
        $receipt->execute([$user, $operation]);
        if ($receipt->rowCount() === 0) {
            $db->commit();
            respond(null, 204);
        }

        if ($method === 'DELETE') {
            $db->prepare('DELETE FROM tareas WHERE client_id = ?')->execute([$key]);
        } else {
            if ($method === 'POST') {
                $db->prepare('INSERT INTO tareas (title, summary, details, columna, priority_level, priority_value,
                    due_date, assignee_name, client_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
                    ->execute([...$fields, $key]);
            }
            $statement = $db->prepare('SELECT id FROM tareas WHERE client_id = ? FOR UPDATE');
            $statement->execute([$key]);
            $id = $statement->fetchColumn();
            if ($id === false) {
                throw new ApiError('La tarea ya no existe en el servidor.', 404);
            }
            if ($method === 'PUT') {
                $db->prepare('UPDATE tareas SET title = ?, summary = ?, details = ?, columna = ?, priority_level = ?,
                    priority_value = ?, due_date = ?, assignee_name = ? WHERE id = ?')->execute([...$fields, $id]);
            }
            if ($photo === null) {
                $db->prepare('DELETE FROM fotos_tarea WHERE tarea_id = ?')->execute([$id]);
            } else {
                $statement = $db->prepare('INSERT INTO fotos_tarea (tarea_id, imagen) VALUES (?, ?)
                    ON DUPLICATE KEY UPDATE imagen = VALUES(imagen)');
                $statement->bindValue(1, $id, PDO::PARAM_INT);
                $statement->bindValue(2, $photo, PDO::PARAM_LOB);
                $statement->execute();
            }
        }
        $db->commit();
    } catch (Throwable $error) {
        $db->rollBack();
        if ($error instanceof PDOException && ($error->errorInfo[1] ?? null) === 1062) {
            throw new ApiError('Ya existe una tarea con ese identificador.', 409);
        }
        throw $error;
    }
    respond(null, $method === 'POST' ? 201 : 204);
});
