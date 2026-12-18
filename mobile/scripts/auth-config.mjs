import { existsSync, writeFileSync } from 'node:fs';
import { authEnvironment, nativeSettings } from '../src/auth-config.ts';

// Keep native URL registration in sync with Expo's client-side environment.
for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}
const settings = nativeSettings(authEnvironment());
writeFileSync('.env.native', Object.entries(settings).map(([name, value]) => `${name}=${value}\n`).join(''));
