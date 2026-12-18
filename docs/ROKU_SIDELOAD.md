# Guía de Sideloading — Canal de Roku (Echado TV)

## 1. Activar Modo Desarrollador en tu Roku
1. Con el control remoto de Roku, presiona la secuencia:
   **Home (3x) → Up (2x) → Right → Left → Right → Left → Right**.
2. Anota la dirección IP que aparece en pantalla, configura una contraseña de desarrollador y reinicia el Roku cuando lo solicite.

## 2. Configurar la URL de tu servidor BFF
Edita `roku/components/MainScene.brs` y reemplaza `https://your-bff-domain.example.com/api/v1` por el dominio público (HTTPS) o la dirección local de tu servidor donde corre el BFF.

## 3. Empaquetar el canal `.zip`
```bash
./roku/package.sh
```
Esto generará `roku/dist/echado-roku-channel.zip`.

## 4. Instalar en Roku
1. Abre en tu navegador `http://<IP_DE_TU_ROKU>` e inicia sesión con usuario `rokudev` y tu contraseña de desarrollador.
2. En **Development Application Installer**, selecciona `roku/dist/echado-roku-channel.zip` y pulsa **Install**.
3. El canal **Echado TV** se abrirá automáticamente y quedará guardado en tu pantalla de inicio.

## 5. Películas locales (MP4 / MKV) en Roku
Para reproducir películas propias directamente en Roku:
1. Coloca tus archivos `.mp4`, `.m4v`, `.mov` o `.mkv` en la carpeta `media/movies/`.
2. Inicia el stack con Docker Compose (`docker compose up -d`).
3. En la pestaña **Películas** del canal de Roku aparecerán primero tus archivos locales listos para reproducir con soporte de adelanto/retroceso (`Range 206`) y remux automático para `.mkv`.
