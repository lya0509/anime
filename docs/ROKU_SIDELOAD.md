# Guía de Sideloading — Canal de Roku (Echado Anime)

## 1. Activar Modo Desarrollador en tu Roku
1. Con el control remoto de Roku, presiona la secuencia:
   **Home (3x) → Up (2x) → Right → Left → Right → Left → Right**.
2. Anota la dirección IP que aparece en pantalla (ej. `http://192.168.1.50`) y configura una contraseña de desarrollador.
3. Reinicia el Roku cuando lo solicite.

## 2. Configurar la IP de tu BFF
Edita `roku/components/MainScene.brs` y reemplaza `http://192.168.1.100:4000/api/v1` por la IP local o dominio de tu servidor donde corre el BFF.

## 3. Empaquetar el canal `.zip`
```bash
./roku/package.sh
```
Esto generará `roku/dist/echado-roku-channel.zip`.

## 4. Instalar en Roku
1. Abre en tu navegador `http://<IP_DEL_ROKU>` e inicia sesión con usuario `rokudev` y tu contraseña.
2. En **Development Application Installer**, selecciona `roku/dist/echado-roku-channel.zip` y pulsa **Install**.
3. El canal **Echado Anime** se abrirá automáticamente en tu TV.
