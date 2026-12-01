<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/http.php';

runApi(['GET'], function (): void {
    $db = db();
    authenticatedUser($db);
    respond($db->query('SELECT id, username FROM usuarios ORDER BY username')->fetchAll(PDO::FETCH_ASSOC));
});
