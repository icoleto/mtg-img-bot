<div align="center">
  <img src="public/logo.jpeg" alt="Logo de MTG Image Bot" width="180">
  <h1>MTG Image Bot</h1>
  <p>Las cartas de Magic, listas para compartir en tu servidor de Discord.</p>
  <p>
    <img src="https://img.shields.io/badge/Node.js-%3E%3D%2020.9-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20.9 o superior">
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.9">
    <img src="https://img.shields.io/badge/Discord.js-v14-5865F2?logo=discord&logoColor=white" alt="Discord.js 14">
  </p>
</div>

---

Bot de Discord que detecta nombres de cartas escritos entre corchetes, busca sus imágenes en [Scryfall](https://scryfall.com/) y las comparte en el chat. Si incluyes varias cartas, las reúne en una sola imagen horizontal y conserva el orden.

## Contenido

- [Qué hace](#qué-hace)
- [Requisitos](#requisitos)
- [Puesta en marcha](#puesta-en-marcha)
- [Configurar Discord](#configurar-discord)
- [Uso](#uso)
- [Configuración](#configuración)
- [Arquitectura](#arquitectura)
- [Desarrollo y pruebas](#desarrollo-y-pruebas)
- [Estado](#estado)
- [Límites y decisiones](#límites-y-decisiones)

## Qué hace

| | |
|---|---|
| 🃏 **Busca cartas** | Resuelve nombres mediante la búsqueda fuzzy de Scryfall. |
| 🖼️ **Comparte imágenes** | Envía una carta como adjunto o compone varias en un PNG horizontal. |
| ↔️ **Respeta el orden** | Mantiene el orden de aparición y las repeticiones. |
| 🧠 **Usa caché** | Guarda cartas e imágenes en memoria para reducir peticiones repetidas. |
| 🛡️ **Controla límites** | Respeta el ritmo de Scryfall y limita el tamaño de los adjuntos. |

## Requisitos

- Node.js **20.9.0 o superior** y npm.
- Una aplicación de Discord con un bot y su token.
- Acceso de red a `api.scryfall.com` y `cards.scryfall.io`.

No necesita base de datos, Docker ni otros servicios.

## Puesta en marcha

```bash
npm install
cp .env.example .env
```

Añade el token del bot a `.env`:

```dotenv
DISCORD_TOKEN=tu_token
```

Después, compila, ejecuta las pruebas e inicia el bot:

```bash
npm run build
npm test
npm start
```

`npm start` carga `.env` con `node --env-file`, disponible desde Node.js 20.6. El archivo `.env` está excluido de Git; no compartas ni publiques el token.

## Configurar Discord

1. Crea una aplicación en el [Portal de Desarrolladores de Discord](https://discord.com/developers/applications).
2. En la pestaña **Bot**, copia el token a `DISCORD_TOKEN` en `.env`.
3. En **Bot → Privileged Gateway Intents**, activa **Message Content Intent**. Sin este intent, Discord no entrega el contenido de los mensajes.
4. Invita el bot con el scope `bot` y estos permisos mínimos:
   - View Channel
   - Read Message History
   - Send Messages
   - Attach Files

URL de invitación (sustituye `TU_APPLICATION_ID` por el ID de tu aplicación):

```text
https://discord.com/oauth2/authorize?client_id=TU_APPLICATION_ID&scope=bot&permissions=101376
```

`101376` corresponde a la suma de los cuatro permisos indicados. Los bots que superan los 10 000 usuarios necesitan la aprobación de Discord para usar privileged intents; no afecta al uso en un servidor privado.

## Uso

Escribe el nombre de una carta entre corchetes:

```text
Creo que [lightning bolt] es una de las mejores cartas rojas.
```

También puedes pedir varias a la vez:

```text
Mi combinación sería [black lotus] + [ancestral recall] + [time walk].
```

**Comportamiento**

- Una carta: envía su imagen como adjunto.
- Varias cartas: genera un PNG horizontal, de izquierda a derecha y en el orden del mensaje.
- Repeticiones: conserva cada aparición.
- Nombres no encontrados: los indica sin descartar las imágenes válidas.
- Mensajes sin referencias, de bots o de webhooks: no responde.

## Configuración

Todas las opciones se definen en `.env`:

| Variable | Valor predeterminado | Descripción |
|---|---:|---|
| `DISCORD_TOKEN` | — | **Obligatorio.** Token del bot. |
| `SCRYFALL_USER_AGENT` | `MTGImgBot/1.0` | Identificador enviado a Scryfall. |
| `CARD_IMAGE_SIZE` | `small` | `small` o `normal`; `normal` ofrece más resolución. |
| `MAX_CARDS_PER_MESSAGE` | `10` | Máximo de referencias procesadas por mensaje. |
| `CACHE_TTL_MS` | `86400000` | Tiempo de vida de la caché (24 horas). |
| `CACHE_MAX_ENTRIES` | `500` | Máximo de entradas por caché en memoria. |
| `COMPOSITE_GAP_PX` | `8` | Separación entre cartas en la imagen compuesta. |
| `MAX_ATTACHMENT_BYTES` | `18874368` | Límite del adjunto: 18 MiB, por debajo del límite de Discord. |
| `LOG_LEVEL` | `info` | Reservado para futuros ajustes de logging. |

La caché solo vive en memoria y se vacía al reiniciar.

## Arquitectura

```text
src/
├── index.ts       Arranque, login y manejo global de errores no controlados
├── config.ts      Lectura y validación de variables de entorno
├── types.ts       Tipos compartidos
├── extractRefs.ts Extracción y normalización de referencias [nombre]
├── scryfall.ts    Cliente de Scryfall, caché, throttle y errores
├── images.ts      Selección, descarga y caché de imágenes
├── compose.ts     Composición horizontal con Sharp
└── discord.ts     Eventos de Discord y construcción de respuestas
```

Las imágenes se mantienen como `Buffer` hasta crear el adjunto; no se generan archivos temporales.

## Desarrollo y pruebas

```bash
npm run build   # Compila src/ y test/ en dist/
npm test        # Compila y ejecuta las pruebas con node --test
npm start       # Inicia el bot usando .env
```

Las pruebas simulan `fetch`: no necesitan conexión a Internet ni token de Discord.

## Estado

- [x] Análisis y planificación
- [x] Bot mínimo y extracción de referencias
- [x] Integración con Scryfall
- [x] Composición y envío de imágenes
- [x] Acabado y documentación

Las comprobaciones automáticas y de integración sin Discord están completadas. La prueba final dentro de un servidor queda pendiente de configurar el token y los permisos.

## Límites y decisiones

- Scryfall recomienda un máximo de 2 peticiones a `/cards/named` por segundo. El cliente espera 500 ms entre llamadas y deduplica consultas iguales.
- Las respuestas `429` se notifican al usuario; no se reintentan de forma agresiva.
- En cartas de doble cara se muestra la cara frontal; no hay sintaxis para pedir la trasera.
- Si una carta no tiene imagen, se cuenta como no resuelta.
- La búsqueda fuzzy puede resolver una impresión distinta a la esperada. La caché mantiene el resultado durante la vida del proceso.
- Las imágenes se componen sin recortar, estirar ni añadir marcas de agua, respetando la política de Scryfall.

### Comprobación manual en Discord

- [ ] El bot conecta y aparece online.
- [ ] `[lightning bolt]` responde con una imagen.
- [ ] `[black lotus] + [ancestral recall] + [time walk]` responde con un PNG horizontal en ese orden.
- [ ] `[lightning bolt] [lightning bolt] [lightning bolt]` conserva las tres copias.
- [ ] `[cartafalsa xyz] + [lightning bolt]` informa del nombre no encontrado y envía la imagen válida.
- [ ] Un mensaje sin corchetes no produce respuesta.
- [ ] Los mensajes del bot y de otros bots se ignoran.
