import { loadConfig } from './config';
import { createDiscordClient } from './discord';
import { loadEnvFile } from './env';
import { startHttpServer, stopHttpServer } from './http';
import { createLogger } from './log';

async function main(): Promise<void> {
  const envLoaded = loadEnvFile();
  const config = loadConfig();
  const logger = createLogger(config.logLevel, { secrets: [config.token] });
  if (envLoaded) logger.debug('[env] .env cargado; las variables inyectadas tienen prioridad');

  const rawRender = process.env.RENDER?.trim().toLowerCase() === 'true' ? 'true' : 'false';
  const rawPort = process.env.PORT?.trim() || '(sin definir)';
  const rawHost = process.env.HOST?.trim() || '(sin definir)';
  logger.info(
    `[http] entorno render=${rawRender} PORT=${rawPort} HOST=${rawHost} -> bind ${config.host}:${config.port}`
  );

  process.on('unhandledRejection', (reason) => {
    logger.error('[process] unhandledRejection', reason);
  });

  const httpServer = await startHttpServer({ host: config.host, port: config.port, logger });
  const address = httpServer.address();
  const port = typeof address === 'object' && address !== null ? address.port : config.port;
  logger.info(`[http] escuchando en http://${config.host}:${port}/health`);

  const client = createDiscordClient(config, logger);
  client.once('ready', () => {
    logger.info(`[discord] conectado como ${client.user?.tag ?? 'bot'}`);
  });

  let closing = false;
  const close = (reason: string, exitCode: number): void => {
    if (closing) return;
    closing = true;
    logger.info(`[process] cerrando (${reason})...`);
    client.destroy();
    void stopHttpServer(httpServer)
      .catch((error: unknown) => logger.error('[http] error al cerrar el servidor', error))
      .finally(() => process.exit(exitCode));
  };

  process.on('SIGINT', () => close('SIGINT', 0));
  process.on('SIGTERM', () => close('SIGTERM', 0));

  try {
    await client.login(config.token);
  } catch (error) {
    logger.error('[discord] error al iniciar sesión', error);
    close('error de login', 1);
  }
}

void main().catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  console.error(`[process] error fatal durante el arranque: ${detail}`);
  process.exitCode = 1;
});
