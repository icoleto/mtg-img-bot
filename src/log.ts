import type { LogLevel } from './config';

export interface Logger {
  debug(message: string): void;
  info(message: string): void;
  warn(message: string): void;
  error(message: string, error?: unknown): void;
}

export type LogEmitter = (level: LogLevel, line: string) => void;

export interface LoggerOptions {
  emit?: LogEmitter;
  secrets?: readonly string[];
}

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

const defaultEmitter: LogEmitter = (level, line) => {
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
};

function formatError(error: unknown): string {
  if (error instanceof Error) return error.stack ?? `${error.name}: ${error.message}`;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error) ?? String(error);
  } catch {
    return String(error);
  }
}

export function createLogger(level: LogLevel = 'info', options: LoggerOptions = {}): Logger {
  const threshold = LEVEL_WEIGHT[level];
  const emit = options.emit ?? defaultEmitter;
  const secrets = (options.secrets ?? []).filter((secret) => secret.length > 0);

  const redact = (message: string): string => {
    let result = message;
    for (const secret of secrets) {
      result = result.replaceAll(secret, () => '[REDACTED]');
    }
    return result;
  };

  const write = (logLevel: LogLevel, message: string): void => {
    if (LEVEL_WEIGHT[logLevel] < threshold) return;
    emit(logLevel, `${new Date().toISOString()} [${logLevel.toUpperCase()}] ${redact(message)}`);
  };

  return {
    debug: (message) => write('debug', message),
    info: (message) => write('info', message),
    warn: (message) => write('warn', message),
    error: (message, error) =>
      write('error', error === undefined ? message : `${message} ${formatError(error)}`)
  };
}
