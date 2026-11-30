import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Logger } from './log';

export interface HttpServerOptions {
  host?: string;
  port?: number;
  logger: Logger;
}

export function startHttpServer(options: HttpServerOptions): Promise<Server> {
  const { host = '0.0.0.0', port = 3000, logger } = options;
  const server = createServer((request, response) => {
    void handleRequest(request, response, logger);
  });

  return new Promise<Server>((resolve, reject) => {
    const onError = (error: Error): void => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = (): void => {
      server.off('error', onError);
      resolve(server);
    };

    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

export function stopHttpServer(server: Server): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (!server.listening) {
      resolve();
      return;
    }

    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
}

async function handleRequest(request: IncomingMessage, response: ServerResponse, logger: Logger): Promise<void> {
  const startedAt = Date.now();
  const method = request.method ?? 'GET';
  const path = normalizePath(request.url ?? '/');
  let status = 500;

  request.resume();

  try {
    if ((method === 'GET' || method === 'HEAD') && path === '/health') {
      status = 200;
      sendJson(response, status, { status: 'ok' }, method !== 'HEAD');
    } else {
      status = 404;
      sendJson(response, status, { error: 'not_found' });
    }
  } catch (error) {
    logger.error('[http] error al responder petición', error);
    if (!response.headersSent) {
      status = 500;
      sendJson(response, status, { error: 'internal_error' });
    }
  } finally {
    logger.info(`[http] ${method} ${path} ${status} ${Date.now() - startedAt}ms`);
  }
}

function normalizePath(rawUrl: string): string {
  let pathname: string;
  try {
    pathname = new URL(rawUrl, 'http://localhost').pathname;
  } catch {
    pathname = rawUrl.split('?')[0] ?? '/';
  }

  return pathname.replace(/\/+$/, '') || '/';
}

function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
  includeBody: boolean = true
): void {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(includeBody ? JSON.stringify(body) : undefined);
}
