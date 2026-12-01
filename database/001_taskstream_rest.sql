-- Aplicar sobre la base kanban_db ya importada.
-- Conserva los IDs y los datos existentes. Compatible con MariaDB de XAMPP.
ALTER TABLE tareas ADD COLUMN IF NOT EXISTS client_id CHAR(36) NULL;
UPDATE tareas SET client_id = UUID() WHERE client_id IS NULL;
ALTER TABLE tareas MODIFY client_id CHAR(36) NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_tareas_client_id ON tareas (client_id);

CREATE TABLE IF NOT EXISTS sesiones_api (
    token_hash CHAR(64) PRIMARY KEY,
    usuario_id INT NOT NULL,
    expires_at DATETIME NOT NULL,
    CONSTRAINT fk_sesion_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS operaciones_sync (
    usuario_id INT NOT NULL,
    operacion_id CHAR(36) NOT NULL,
    registrada_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (usuario_id, operacion_id),
    CONSTRAINT fk_operacion_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS fotos_tarea (
    tarea_id INT PRIMARY KEY,
    imagen MEDIUMBLOB NOT NULL,
    CONSTRAINT fk_foto_tarea FOREIGN KEY (tarea_id) REFERENCES tareas (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
