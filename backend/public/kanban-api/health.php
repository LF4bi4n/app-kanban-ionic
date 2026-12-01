<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/http.php';

runApi(['GET'], function (): void {
    $db = db();
    $db->query('SELECT 1 FROM tareas JOIN sesiones_api JOIN operaciones_sync JOIN fotos_tarea LIMIT 0');
    respond(['status' => 'ok']);
});
