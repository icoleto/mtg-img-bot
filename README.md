# MTG Image Bot

Bot de Discord que detecta nombres de cartas de Magic: The Gathering escritos entre corchetes y responde con sus imágenes de Scryfall.

## Estado

- [x] Fase 1: análisis y planificación
- [x] Fase 2: bot mínimo y extracción de referencias
- [x] Fase 3: integración con Scryfall
- [x] Fase 4: composición y envío de imágenes
- [x] Fase 5: acabado y documentación

Comprobaciones automáticas y de integración sin Discord: completadas.  
Comprobación final dentro de un servidor de Discord: pendiente de configurar el token y los permisos (ver apartado siguiente).

## Requisitos

- Node.js >= 20.9.0 (Sharp lo requiere).
- npm.
- Una aplicación/bot de Discord con token.
- Acceso de red a `api.scryfall.com` y `cards.scryfall.io`.

No se necesitan base de datos, Docker ni servicios adicionales.

## Puesta en marcha

```bash
npm install
cp .env.example .env
# Editar .env y rellenar DISCORD_TOKEN
npm run build
npm test
npm start
```

`npm start` usa `node --env-file=.env`, disponible en Node >= 20.6. El archivo `.env` está ignorado por Git.

## Configuración de Discord

1. Crear la aplicación y el bot en <https://discord.com/developers/applications>.
2. Copiar el **bot token** a `DISCORD_TOKEN` en `.env`.
3. En la pestaña **Bot**, activar **Message Content Intent** dentro de *Privileged Gateway Intents*. Sin esto, el bot recibe `message.content` vacío y no detecta nada.
4. Invitar al bot con scope `bot` y estos permisos:
   - View Channel
   - Read Message History
   - Send Messages
   - Attach Files
5. URL de invitación orientativa (sustituye el ID):

```text
https://discord.com/oauth2/authorize?client_id=TU_APPLICATION_ID&scope=bot&permissions=101376
```

El valor `101376` es la suma de los cuatro permisos indicados.

> Nota: bots que superen 10 000 usuarios necesitan la aprobación de Discord para privileged intents. No afecta al MVP en un servidor privado.

## Uso

Escribe nombres de cartas entre corchetes:

```text
Creo que [lightning bolt] es una de las mejores cartas rojas.
```

```text
Mi combinación sería [black lotus] + [ancestral recall] + [time walk].
```

```text
[lightning bolt] [lightning bolt] [lightning bolt]
```

Comportamiento:

- Una carta → un archivo adjunto con su imagen.
- Varias cartas → un único PNG horizontal, de izquierda a derecha, en el mismo orden en que aparecieron.
- Referencias repetidas → se mantienen todas.
- Nombres no encontrados → se listan en el texto y no impiden enviar las imágenes válidas.
- Mensajes sin corchetes → el bot no responde.
- Mensajes de bots o webhooks → se ignoran.

## Variables de entorno

| Variable | Default | Descripción |
|---|---:|---|
| `DISCORD_TOKEN` | — | Obligatorio. Token del bot. |
| `SCRYFALL_USER_AGENT` | `MTGImgBot/1.0` | Identificador enviado a Scryfall. |
| `CARD_IMAGE_SIZE` | `small` | `small` o `normal`. `small` cumple SPEC; `normal` da más resolución. |
| `MAX_CARDS_PER_MESSAGE` | `10` | Máximo de referencias procesadas por mensaje. |
| `CACHE_TTL_MS` | `86400000` | TTL de caché de cartas e imágenes (24 h). |
| `CACHE_MAX_ENTRIES` | `500` | Máximo de entradas en memoria por caché. |
| `COMPOSITE_GAP_PX` | `8` | Separación horizontal entre cartas. |
| `MAX_ATTACHMENT_BYTES` | `18874368` | Límite propio de seguridad (18 MiB), por debajo del límite de Discord. |
| `LOG_LEVEL` | `info` | Reservado para futuros ajustes de logging. |

La caché es solo en memoria: se pierde al reiniciar. No se usa persistencia.

## Arquitectura

```text
src/
├─ index.ts         arranque, login y manejo de rejectiones globales
├─ config.ts        lectura y validación de variables de entorno
├─ types.ts         tipos compartidos
├─ extractRefs.ts   extracción y normalización de [nombres]
├─ scryfall.ts      cliente /cards/named, caché, throttle y errores
├─ images.ts        selección de cara/URL, descarga y caché de imágenes
├─ compose.ts       composición horizontal con Sharp
└─ discord.ts       eventos de Discord y construcción de la respuesta
```

No se crean archivos temporales: las imágenes viajan como `Buffer` hasta `AttachmentBuilder`.

## Límites y decisiones

- `/cards/named` permite 2 peticiones/segundo. El cliente espera 500 ms entre llamadas y deduplica consultas iguales.
- Una respuesta `429` de Scryfall se informa al usuario y no se reintenta de forma agresiva.
- En cartas de doble cara se muestra la cara frontal. No hay sintaxis para pedir la trasera.
- Si una carta no tiene imagen disponible, se cuenta como no resuelta.
- fuzzy puede resolver una impresión distinta a la esperada; la caché estabiliza el resultado mientras el proceso sigue vivo.
- Las imágenes se componen sin recortar, estirar ni añadir marcas de agua, respetando la política de Scryfall.

## Desarrollo y pruebas

```bash
npm run build   # compila src/ y test/ a dist/
npm test        # build + node --test
npm start       # ejecuta el bot con .env
```

Los tests usan `fetch` simulado, así que no necesitan red ni token.

Comprobación real realizada durante el desarrollo:

```bash
node -e "fetch('https://api.scryfall.com/cards/named?fuzzy=lightning%20bolt',{headers:{'User-Agent':'MTGImgBot/1.0','Accept':'application/json'}}).then(async r=>{const c=await r.json();console.log(r.status,c.name,c.image_uris?.small)})"
```

También se verificó el flujo completo sin Discord con `[black lotus] + [ancestral recall] + [time walk]`: tres cartas resueltas y un PNG horizontal de 454×204 px (`146×3 + 8×2`).

## Checklist de verificación en Discord

Con el token y los permisos configurados, comprobar:

- [ ] El bot conecta y aparece online.
- [ ] `[lightning bolt]` responde con una imagen.
- [ ] `[black lotus] + [ancestral recall] + [time walk]` responde con un único PNG horizontal en ese orden, de izquierda a derecha.
- [ ] `[lightning bolt] [lightning bolt] [lightning bolt]` responde con tres copias.
- [ ] `[cartafalsa xyz] + [lightning bolt]` avisa del nombre no encontrado y envía la imagen válida.
- [ ] Un mensaje sin corchetes no produce respuesta.
- [ ] Los mensajes del propio bot y de otros bots se ignoran.
