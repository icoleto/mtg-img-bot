# Proyecto: Discord Magic Card Bot

Quiero desarrollar un bot para Discord cuya funcionalidad principal sea detectar referencias a cartas de Magic: The Gathering escritas entre corchetes en los mensajes de los usuarios y responder automáticamente mostrando las imágenes de dichas cartas.

## 1. Objetivo funcional

El bot debe escuchar los mensajes de los servidores y canales de Discord en los que tenga permisos.

Cuando detecte uno o varios nombres de cartas escritos entre corchetes, deberá buscar esas cartas en la API de Scryfall, descargar sus imágenes en tamaño reducido y devolverlas en el chat.

Ejemplos:

**Caso 1: Una carta**

Mensaje:
`Creo que [lightning bolt] es una de las mejores cartas rojas.`

Respuesta:
Imagen de Lightning Bolt.

**Caso 2: Varias cartas**

Mensaje:
`Mi combinación sería [black lotus] + [ancestral recall] + [time walk].`

Respuesta:
Un único archivo PNG que contenga las tres imágenes, colocadas horizontalmente, una al lado de otra y respetando el orden de aparición de izquierda a derecha.

**Caso 3: Varias apariciones de la misma carta**

Mensaje:
`[daze] [daze]`

Solo se envía una imagen y un enlace. Una impresión se considera duplicada cuando Scryfall devuelve el mismo `id`, o el mismo `set` y `collector_number` si no hay `id`. Esto también aplica cuando dos textos distintos resuelven por fuzzy a la misma impresión. Impresiones distintas de un mismo nombre sí se envían por separado, conservando la posición de la primera aparición.

Los nombres que no se puedan resolver también se informan una sola vez, aunque se repitan.

**Caso 4: Carta inexistente**

Si alguna referencia no corresponde a una carta encontrada, informar del nombre que no se ha podido resolver. No debe impedir que se procesen las demás cartas válidas.

**Caso 5: Mensaje sin referencias**

Si un mensaje no contiene ninguna expresión entre corchetes, el bot no debe hacer absolutamente nada.

**Caso 6: Enlaces a Scryfall**

Toda respuesta con al menos una carta resuelta debe incluir enlaces a Scryfall, enviados en un mensaje corto **debajo de la imagen** para no saturar el chat. Ese mensaje debe suprimir los embeds de los enlaces para que no se generen vistas previas grandes:

- Una sola carta: únicamente el nombre de la carta como hipervínculo a su página de Scryfall.
- Varias cartas: cabecera `All cards` que también es hipervínculo a una búsqueda de Scryfall con todas las cartas, seguida de una línea `- [nombre](url)` por carta, enlazada a su propia página. Cada impresión aparece una sola vez en la lista y en la imagen.
- La búsqueda de `All cards` usa `s:<set> cn:<número>` por carta, unida por `or`, con `order=color&unique=prints`. Las impresiones repetidas se deduplican tanto en la búsqueda como en la lista.
- Si falta el set o el número de coleccionista de alguna carta, se usa su nombre exacto en la búsqueda.
- Si no hay ninguna carta resuelta, no se añade ningún enlace.

Ejemplo con una carta:

```text
[Black Lotus](https://scryfall.com/card/vma/4/black-lotus)
```

Ejemplo con varias:

```text
[All cards](https://scryfall.com/search?q=s:vma+cn:4+or+s:vma+cn:1+or+s:vma+cn:2&order=color&unique=prints):
- [Black Lotus](https://scryfall.com/card/vma/4/black-lotus)
- [Ancestral Recall](https://scryfall.com/card/vma/1/ancestral-recall)
- [Time Walk](https://scryfall.com/card/vma/2/time-walk)
```

## 2. Integración con Scryfall

Utilizar la API pública de Scryfall:
https://api.scryfall.com/

Para buscar cartas, utilizar preferentemente el endpoint de búsqueda por nombre fuzzy.

Requisitos:
- Resolver nombres de cartas aunque existan pequeñas diferencias de escritura.
- Obtener la imagen en formato reducido, preferentemente `image_uris.small`.
- Contemplar cartas de doble cara y utilizar `card_faces` cuando sea necesario.
- Obtener `set`, `collector_number` y `scryfall_uri` para construir los enlaces del caso 6.
- Respetar las recomendaciones de uso y limitación de peticiones de Scryfall.
- Implementar caché de resultados para evitar peticiones repetidas.
- Gestionar cartas no encontradas y errores de API.

No implementar scraping ni descargar bases de datos completas de cartas.

## 3. Procesamiento de imágenes

Utilizar una librería apropiada para manipulación de imágenes, por ejemplo Sharp.

Comportamiento:

- Si se encuentra una sola carta, enviar directamente su imagen como adjunto.
- Si se encuentran varias cartas, generar un único PNG compuesto.
- Las imágenes deben aparecer horizontalmente, una al lado de otra, de izquierda a derecha.
- Mantener la relación de aspecto original.
- No deformar ni recortar las cartas.
- Mantener una altura homogénea.
- Añadir un pequeño espacio entre imágenes.
- Mantener exactamente el orden de aparición en el mensaje original.
- Eliminar los archivos temporales cuando ya no sean necesarios.

El resultado debe ser una imagen limpia y legible, optimizada para visualizarse en Discord.

## 4. Arquitectura y tecnología

Si el repositorio está vacío, utilizar como punto de partida:

- Node.js.
- TypeScript.
- discord.js.
- Sharp para procesamiento de imágenes.
- API REST de Scryfall.

Si el repositorio ya contiene una estructura o tecnología definida, inspeccionarla y aprovecharla antes de introducir cambios.

Mantener una arquitectura sencilla, modular y fácil de mantener.

Separar responsabilidades:
- Discord bot / gestión de eventos.
- Detección y extracción de nombres entre corchetes.
- Cliente de Scryfall.
- Descarga y caché de imágenes.
- Composición de imágenes.
- Generación de enlaces a Scryfall.
- Carga opcional de `.env` y lectura de variables inyectadas.
- Gestión de configuración y errores.

## 5. Requisitos técnicos

- No procesar mensajes enviados por el propio bot ni por otros bots.
- Evitar respuestas innecesarias cuando no existan referencias.
- Gestionar correctamente los permisos e intents de Discord, incluyendo Message Content Intent.
- Utilizar variables de entorno para tokens y configuración sensible, tanto desde un `.env` local como inyectadas por la plataforma de despliegue, sin exigir `.env` en producción.
- No incluir credenciales en el código ni subirlas al repositorio.
- Incluir un `.env.example`.
- Gestionar los límites de tamaño de archivos adjuntos de Discord.
- Evitar bloquear el procesamiento de mensajes mientras se descargan imágenes.
- Implementar manejo de errores y logs razonables.
- No introducir infraestructura innecesaria ni bases de datos si no son necesarias.

## 6. Observabilidad, healthcheck y despliegue

El proceso debe registrar:

- Cada petición HTTP recibida: método, ruta, código de estado y duración.
- Cada mensaje de Discord con referencias: autor, canal, guild y número de referencias, sin guardar el contenido completo del mensaje.
- El tamaño de cada imagen generada justo antes de enviarla: bytes y dimensiones cuando estén disponibles.
- Nunca debe imprimirse el token de Discord ni otras credenciales; se redactan en cualquier log, incluidos los errores.

El proceso debe levantar un servidor HTTP propio usando `node:http`, enlazado a `HOST` (por defecto `0.0.0.0`) y `PORT`. El puerto se lee siempre de la variable de entorno inyectada `PORT`; si no está presente, el valor por defecto es `3000` en local y `10000` cuando `RENDER=true`. En Render el host se fuerza a `0.0.0.0` aunque se haya definido `HOST`, porque Render solo enruta tráfico a ese host. El arranque debe registrar los valores efectivos de `RENDER`, `PORT`, `HOST` y el `bind` resultante para poder diagnosticar despliegues fallidos.

- `GET /health` → `200` con `{"status":"ok"}` y `Cache-Control: no-store`.
- `HEAD /health` → `200` con las mismas cabeceras y sin cuerpo, para sondas que usan `HEAD`.
- `/health/` se trata como `/health`; la ruta se normaliza antes de compararla.
- Cualquier otra ruta, y `POST /health`, → `404`.

El endpoint es de **liveness**: indica que el proceso está vivo, no que Discord esté conectado. Sirve para que el proveedor de hosting (por ejemplo Render) o un ping externo mantenga activa la instancia.

La configuración debe poder leerse exclusivamente de variables de entorno inyectadas por la plataforma, sin archivos de configuración adicionales. Si existe un `.env` en el directorio de trabajo, se carga automáticamente; su ausencia no es un error. Las variables ya inyectadas tienen prioridad sobre las del `.env`. El arranque de producción debe funcionar con `npm ci && npm run build` y `npm start`, sin añadir dependencias. En Render se configuran Build Command `npm ci && npm run build`, Start Command `npm start` y Health Check Path `/health`; `PORT` lo inyecta Render y no debe fijarse a mano.

## 7. Estrategia de implementación

IMPORTANTE: No intentes implementar todo el proyecto de golpe.

Quiero que trabajes por fases, verificando cada una antes de continuar.

**Fase 1: Análisis y planificación**
- Inspecciona el repositorio.
- Comprueba qué herramientas y dependencias existen.
- Propón una estructura de proyecto.
- Identifica los requisitos de configuración de Discord.
- Presenta un plan breve y concreto.

**Fase 2: Bot mínimo funcional**
- Implementa la conexión con Discord.
- Detecta correctamente las expresiones entre corchetes.
- Comprueba que ignora mensajes que no contienen referencias.
- Verifica que no procesa sus propios mensajes.

**Fase 3: Integración Scryfall**
- Implementa búsquedas.
- Descarga imágenes.
- Comprueba que se resuelven correctamente varios nombres de cartas.
- Gestiona los errores.

**Fase 4: Composición de imágenes**
- Implementa el envío individual.
- Implementa la composición PNG para múltiples cartas.
- Añade los enlaces a Scryfall del caso 6.
- Comprueba orden, dimensiones y calidad.

**Fase 5: Acabado**
- Implementa caché.
- Añade logging de peticiones HTTP, de mensajes de Discord y del tamaño de las imágenes generadas.
- Añade el servidor HTTP con `/health`.
- Revisa gestión de errores.
- Añade documentación, incluido el despliegue con variables inyectadas.
- Ejecuta los tests y comprueba que el proyecto funciona.

## 8. Forma de trabajar

Quiero que actúes como un desarrollador senior.

- Prioriza soluciones sencillas y mantenibles.
- No añadas dependencias sin necesidad.
- No sobreingenierices el proyecto.
- Antes de modificar archivos, entiende la estructura existente.
- No des por terminada una fase sin verificarla.
- Si detectas un problema, intenta solucionarlo antes de continuar.
- Si una decisión técnica importante no está clara, explícala antes de tomarla.
- Mantén actualizado un pequeño checklist de tareas completadas y pendientes.

Empieza por la fase 1 y, una vez presentado el plan, comienza la implementación incremental sin esperar mi confirmación para cada paso, salvo que necesites alguna credencial o decisión que no puedas resolver razonablemente.

El objetivo final es disponer de un bot de Discord funcional, ligero, fiable y fácil de desplegar.