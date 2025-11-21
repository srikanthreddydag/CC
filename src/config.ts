import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load environment variables
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: join(__dirname, '..', '.env') });

export interface IntuneConfig {
  tenantId: string;
  clientId: string;
  certificatePath: string;
  privateKeyPath: string;
  certificateThumbprint: string;
}

function getEnvVar(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const config: IntuneConfig = {
  tenantId: getEnvVar('INTUNE_TENANT_ID'),
  clientId: getEnvVar('INTUNE_CLIENT_ID'),
  certificatePath: getEnvVar('INTUNE_CERTIFICATE_PATH'),
  privateKeyPath: getEnvVar('INTUNE_PRIVATE_KEY_PATH'),
  certificateThumbprint: getEnvVar('INTUNE_CERTIFICATE_THUMBPRINT'),
};
