# TaskStream

TaskStream convierte el tablero Kanban de la Unidad I en un cliente móvil Ionic con API REST en PHP y persistencia en MariaDB. El tablero lista, crea, edita, mueve y elimina tareas. Cada tarea puede tener una foto. La pestaña **Progreso** usa el mismo estado del tablero, incluidos los cambios locales pendientes.

## Ejecutar en Windows con XAMPP

1. Inicia **MySQL** en XAMPP. En phpMyAdmin, crea y selecciona `kanban_db` e importa [kanban_db.sql](kanban_db.sql) en una base nueva.
2. En esa misma base importa [001_taskstream_rest.sql](database/001_taskstream_rest.sql). En una instalación que ya usa el volcado, empieza directamente por este paso.
3. Si necesitas una cuenta de demostración, ejecuta el siguiente comando. Escribe la contraseña cuando el proceso lea la primera línea de la terminal. En una terminal sin enmascaramiento, puedes pasarla por stdin desde una entrada segura de PowerShell.

   ```powershell
   $secret = Read-Host "Contraseña de demo_local" -AsSecureString
   $credential = [pscredential]::new('demo_local', $secret)
   $credential.GetNetworkCredential().Password | & C:\xampp\php\php.exe backend/create-user.php demo_local
   Remove-Variable secret,credential
   ```

4. Inicia la API en una terminal. Usa PHP de XAMPP y la base de MariaDB ya activa. La raíz pública solo contiene las rutas API.

   ```powershell
   & C:\xampp\php\php.exe -d display_errors=0 -d display_startup_errors=0 -d log_errors=1 -S 127.0.0.1:8000 -t backend/public
   ```

5. En otra terminal, ejecuta el cliente con Node.js según [package.json](package.json).

   ```powershell
   npm.cmd ci
   npm.cmd start
   ```

6. Abre `http://localhost:4200`. En **Configurar servidor**, la URL web inicial es `http://127.0.0.1:8000/kanban-api`. **Probar conexión** consulta el estado de la API y las tablas esperadas. Inicia sesión con una cuenta de la tabla `usuarios`.

La API local usa por defecto `127.0.0.1:3306`, la base `kanban_db` y la cuenta local `root` sin contraseña. Para otra instalación, define las variables `TASKSTREAM_DB_HOST`, `TASKSTREAM_DB_PORT`, `TASKSTREAM_DB_NAME`, `TASKSTREAM_DB_USER` y `TASKSTREAM_DB_PASSWORD` en la terminal que inicia PHP. Usa HTTPS, una cuenta de base de datos dedicada y un servidor PHP de despliegue fuera del entorno de demostración local. `TASKSTREAM_ORIGINS` acepta orígenes adicionales separados por comas.

## Arquitectura

```mermaid
flowchart LR
    U["Usuario"] --> APP["Ionic + Angular<br/>Tablero, progreso y fotos"]
    APP -->|"HTTPS en despliegue · JSON y Bearer"| API["API REST PHP"]
    API -->|"Consultas preparadas mediante PDO"| DB[("MariaDB<br/>Tareas, usuarios, sesiones y fotos")]
    APP <-->|"Caché y cambios pendientes"| LOCAL[("IndexedDB del dispositivo")]
```

Angular mantiene la interfaz y llama a PHP mediante [ApiService](src/app/services/api.service.ts). PHP valida los campos, autentica el token y accede a MariaDB mediante PDO. El tablero es compartido entre las cuentas autenticadas. El dispositivo guarda una copia de las tareas y una cola separada por URL de API y usuario. Las fotos se comprimen en el cliente y se intercambian como JPEG en el JSON.

### Endpoints y métodos

Todas las rutas cuelgan de `/kanban-api`. Las rutas de tareas y usuarios requieren `Authorization: Bearer <token>`. Las escrituras de tareas requieren un UUID propio en `X-Operation-Id`.

| Método | Ruta | Propósito | Respuesta correcta |
| --- | --- | --- | --- |
| GET | `/health.php` | Verificar acceso a la base y sus tablas | `200` |
| POST | `/login.php` | Validar credenciales y emitir una sesión de siete días | `200` |
| DELETE | `/login.php` | Revocar la sesión actual | `204` |
| GET | `/usuarios.php` | Sugerir nombres de responsables sin exponer contraseñas | `200` |
| GET | `/tareas.php` | Recuperar el tablero | `200` |
| POST | `/tareas.php` | Crear tarea y su foto opcional | `201` |
| PUT | `/tareas.php` | Actualizar, mover o cambiar la foto de una tarea | `204` |
| DELETE | `/tareas.php?client_id=<uuid>` | Eliminar una tarea y su foto | `204` |

Una escritura repetida con el mismo identificador de operación devuelve `204` y se aplica una sola vez. Los errores devuelven `{"message":"…"}` con el estado HTTP correspondiente, como `401` para una sesión inválida, `404` para una tarea que ya no existe, `409` para un identificador duplicado y `422` para campos inválidos. La interfaz muestra progreso en las solicitudes y ofrece reintentar o descartar una operación rechazada.

### Modelo JSON

El inicio de sesión acepta `{"username":"demo_local","password":"<contraseña>"}` y devuelve `{"user":{"id":3,"username":"demo_local"},"token":"<token>"}`. El siguiente objeto representa el cuerpo de POST y PUT. GET devuelve una lista de objetos con la misma estructura.

```json
{
  "client_id": "6eb3c404-7e92-453e-9b88-f0d847ef3cdc",
  "title": "Preparar demo del tablero",
  "summary": "Mostrar el flujo sin conexión",
  "details": "Mover la tarjeta a Terminadas al recuperar la conexión.",
  "columna": "inprogress-column",
  "priority_level": "Medium",
  "due_date": null,
  "assignee_name": "demo_local",
  "photo": null
}
```

Las columnas válidas son `todo-column`, `inprogress-column`, `review-column` y `done-column`. La fecha usa `AAAA-MM-DD` o `null`. El campo `photo` acepta `null` o una URL `data:image/jpeg;base64,…` de una imagen de hasta 180 KiB y 1024 píxeles por lado.

## Cambios de base de datos

| Cambio | Qué guarda | Efecto sobre la base previa |
| --- | --- | --- |
| `tareas.client_id` e índice único | UUID estable de cada tarea, incluso si se creó offline | Asigna un UUID a cada tarea existente y conserva su ID numérico |
| `sesiones_api` | Hash del token, usuario y vencimiento | Añade sesiones revocables sin cambiar usuarios ni sus contraseñas |
| `operaciones_sync` | Identificador de cada escritura confirmada por usuario | Evita duplicados cuando se reenvía una solicitud |
| `fotos_tarea` | Una imagen JPEG opcional por tarea | Añade adjuntos y los elimina en cascada al borrar la tarea |

La migración es repetible en MariaDB y deja el volcado original como punto de partida. Utiliza el [archivo de migración](database/001_taskstream_rest.sql) para llevar los cambios a otra instalación. El responsable sigue siendo un nombre de texto para conservar los valores existentes.

## Sincronización

```mermaid
flowchart TD
    IN["Abrir tablero"] --> CACHE["Leer tareas y pendientes de IndexedDB"]
    CACHE --> VIEW["Mostrar datos locales"]
    EDIT["Crear, editar, mover o eliminar"] --> SAVE["Guardar operación con UUID en IndexedDB"]
    SAVE --> VIEW
    VIEW --> CHECK{"¿Responde la API?"}
    CHECK -- "Aún no" --> OFF["Mostrar sin conexión y conservar los cambios"]
    OFF --> RETRY["Recuperación de red, reintento periódico o manual"]
    RETRY --> CHECK
    CHECK -- "Sí" --> SEND["Enviar pendientes en orden"]
    SEND --> VALID{"¿Operación aceptada?"}
    VALID -- "Sí" --> COMMIT["Confirmar una vez y retirar de la cola local"]
    COMMIT --> GET["Consultar tablero remoto y actualizar la caché"]
    VALID -- "Error definitivo" --> ERROR["Mostrar error y permitir reintentar o descartar"]
    VALID -- "Interrupción de red" --> OFF
```

La primera sesión necesita acceso a la API. Una sesión ya iniciada puede consultar la caché y hacer cambios sin conexión. Al volver la red, la API confirma cada cambio en una transacción. Después se descarga el estado remoto. Entre dispositivos, la última actualización aceptada prevalece para una tarea compartida. El shell de la app nativa se empaqueta en el APK. Para probar en web que los datos sobreviven a una recarga, interrumpe solo la API y deja Angular disponible.

## Multimedia y demostración

Abre una tarea y elige **Adjuntar foto**. En la app nativa también aparece **Tomar foto**. La vista previa se muestra durante la edición y en la tarjeta guardada. Al trabajar offline se guarda con la operación pendiente y se adjunta al sincronizar. La galería original del dispositivo sigue disponible en su pestaña.

La rama de entrega genera un APK de depuración en GitHub Actions. Descarga el artefacto `TaskStream-Android-debug` de la ejecución exitosa, extrae `app-debug.apk` e instálalo en el teléfono. También puedes compilar localmente si ya tienes Android Studio y el SDK.

```powershell
npm.cmd run build
npx.cmd cap sync android
npx.cmd cap open android
```

La URL inicial de Android es `http://10.0.2.2:8000/kanban-api`. Para un teléfono en la misma red, inicia PHP con `-S 0.0.0.0:8000` en una red de confianza y configura la IP de la PC en el teléfono.

Guion de demostración:

1. Inicia sesión y muestra las tareas obtenidas por GET.
2. Crea una tarea con foto, edita su columna y comprueba la pestaña **Progreso**.
3. Desactiva la red, edita la tarea y muestra el contador de pendientes.
4. Recupera la red y comprueba que el cambio se conserva después de volver a consultar.
5. Elimina la tarea y comprueba que desaparece de la lista.

### Evidencia web con tamaño móvil

- [Tablero conectado con una foto adjunta](evidencia/01-tablero-foto.png).
- [Edición persistida tras recargar con la API interrumpida](evidencia/02-sin-conexion.png).
- [Progreso actualizado después de recuperar la conexión](evidencia/03-progreso-sincronizado.png).

Se verificaron en Edge el GET inicial, POST con foto, PUT que quedó en cola durante una interrupción de la API, reintento al recuperar la conexión y DELETE final. También se confirmó en MariaDB que reenviar el mismo identificador de operación no vuelve a crear la tarea. La compilación web, el lint y las nueve pruebas Angular pasaron. Las capturas corresponden a la versión web en tamaño móvil.

## Registro de uso de IA

| Etapa | Evidencia del proceso |
| --- | --- |
| Diagnóstico | La revisión inicial identificó que el cliente esperaba una API PHP ausente, que el modo offline solo leía datos y que el tablero insertaba datos de tareas como HTML. |
| Diseño | Se trabajó con IA para conservar el volcado original, poner PHP entre Ionic y MariaDB y usar UUID de tarea y operación para sincronizar con reintentos. |
| Implementación | Se incorporaron API autenticada, cola local, estado de red, renderizado con Angular, compresión de fotos y un panel de progreso alimentado por el tablero. |
| Verificación | Se cotejaron el modelo JSON y los métodos HTTP con la implementación, se aplicó la migración y se comprobó el comportamiento contra MariaDB. |

El código de esta entrega es la evidencia reproducible de las decisiones. Compilación, lint y pruebas se ejecutan con `npm.cmd run build`, `npm.cmd run lint` y `npm.cmd test -- --watch=false`.
