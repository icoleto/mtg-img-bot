import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Carga un archivo .env si existe. Las variables ya presentes en process.env
 * tienen prioridad, igual que con `node --env-file`.
 * Devuelve true solo cuando el archivo existía y se leyó.
 */
export function loadEnvFile(filePath: string = resolve(process.cwd(), '.env')): boolean {
  let contents: string;

  try {
    contents = readFileSync(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }

  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const declaration = trimmed.startsWith('export ') ? trimmed.slice(7) : trimmed;
    const separator = declaration.indexOf('=');
    if (separator <= 0) continue;

    const key = declaration.slice(0, separator).trim();
    if (!KEY_PATTERN.test(key)) continue;

    if (process.env[key] === undefined) {
      process.env[key] = parseValue(declaration.slice(separator + 1));
    }
  }

  return true;
}

function parseValue(raw: string): string {
  const value = raw.trim();
  const quote = value[0];

  if (quote === '"' || quote === "'") {
    const closingIndex = value.indexOf(quote, 1);
    if (closingIndex !== -1) return value.slice(1, closingIndex);
  }

  return value.replace(/\s+#.*$/, '');
}
