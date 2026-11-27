import { loadConfig } from './config';
import { createDiscordClient } from './discord';

process.on('unhandledRejection', (reason) => {
  console.error('[process] unhandledRejection:', reason);
});

function main(): void {
  const config = loadConfig();
  const client = createDiscordClient(config);

  client.once('ready', () => {
    console.log(`[discord] conectado como ${client.user?.tag ?? 'bot'}`);
  });

  void client.login(config.token).catch((error: unknown) => {
    console.error('[discord] error al iniciar sesión:', error);
    process.exitCode = 1;
  });
}

main();
