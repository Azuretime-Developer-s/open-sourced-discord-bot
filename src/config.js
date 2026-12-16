import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const COMMAND_NAMES = Object.freeze([
  'ping',
  'print',
  'message-logs',
  'configjson',
  'mentiontodm',
  'ban',
  'kick',
  'timeout',
  'mute',
  'unmute',
  'purge',
  'unban'
]);

const configPath = new URL('../config.json', import.meta.url);
const configFilePath = fileURLToPath(configPath);
const snowflakePattern = /^\d{17,20}$/;

export function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export function validateBotConfig(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error('config.json must contain a JSON object.');
  }

  const allowedKeys = [
    'botName',
    'botOwnerId',
    'reportRecipientIds',
    'ownerSupportCooldownDays',
    'reportCooldownSeconds',
    'features'
  ];
  const unexpectedKeys = Object.keys(config).filter(key => !allowedKeys.includes(key));
  if (unexpectedKeys.length) {
    throw new Error(`Unknown config.json setting(s): ${unexpectedKeys.join(', ')}.`);
  }

  if (
    typeof config.botName !== 'string' ||
    !config.botName.trim() ||
    config.botName.trim().length > 80
  ) {
    throw new Error('config.json botName must be a non-empty string of at most 80 characters.');
  }

  if (
    typeof config.botOwnerId !== 'string' ||
    (config.botOwnerId !== '' && !snowflakePattern.test(config.botOwnerId))
  ) {
    throw new Error('config.json botOwnerId must be empty or a valid Discord user ID.');
  }

  if (
    !Array.isArray(config.reportRecipientIds) ||
    config.reportRecipientIds.length > 25 ||
    config.reportRecipientIds.some(id => typeof id !== 'string' || !snowflakePattern.test(id)) ||
    new Set(config.reportRecipientIds).size !== config.reportRecipientIds.length
  ) {
    throw new Error('config.json reportRecipientIds must be a list of up to 25 unique Discord user IDs.');
  }

  if (
    !Number.isInteger(config.ownerSupportCooldownDays) ||
    config.ownerSupportCooldownDays < 1 ||
    config.ownerSupportCooldownDays > 365
  ) {
    throw new Error('config.json ownerSupportCooldownDays must be an integer from 1 to 365.');
  }

  if (
    !Number.isInteger(config.reportCooldownSeconds) ||
    config.reportCooldownSeconds < 0 ||
    config.reportCooldownSeconds > 86_400
  ) {
    throw new Error('config.json reportCooldownSeconds must be an integer from 0 to 86400.');
  }

  if (!config.features || typeof config.features !== 'object' || Array.isArray(config.features)) {
    throw new Error('config.json features must be an object of command-name booleans.');
  }

  const featureNames = Object.keys(config.features);
  const missingFeatures = COMMAND_NAMES.filter(name => !featureNames.includes(name));
  const unexpectedFeatures = featureNames.filter(name => !COMMAND_NAMES.includes(name));
  if (missingFeatures.length || unexpectedFeatures.length) {
    const problems = [];
    if (missingFeatures.length) problems.push(`missing: ${missingFeatures.join(', ')}`);
    if (unexpectedFeatures.length) problems.push(`unknown: ${unexpectedFeatures.join(', ')}`);
    throw new Error(`config.json features must match supported command names (${problems.join('; ')}).`);
  }

  for (const name of COMMAND_NAMES) {
    if (typeof config.features[name] !== 'boolean') {
      throw new Error(`config.json features.${name} must be true or false.`);
    }
  }

  return {
    botName: config.botName.trim(),
    botOwnerId: config.botOwnerId,
    reportRecipientIds: [...config.reportRecipientIds],
    ownerSupportCooldownDays: config.ownerSupportCooldownDays,
    reportCooldownSeconds: config.reportCooldownSeconds,
    features: { ...config.features }
  };
}

export function loadBotConfig() {
  let contents;
  try {
    contents = readFileSync(configPath, 'utf8');
  } catch (error) {
    throw new Error(`Could not read config.json at ${configPath.pathname}: ${error.message}`, {
      cause: error
    });
  }

  let config;
  try {
    config = JSON.parse(contents);
  } catch (error) {
    throw new Error(`Could not parse config.json: ${error.message}`, { cause: error });
  }

  return validateBotConfig(config);
}

export function saveBotConfig(config) {
  const validatedConfig = validateBotConfig(config);
  const temporaryPath = `${configFilePath}.${randomUUID()}.tmp`;
  const serializedConfig = `${JSON.stringify(validatedConfig, null, 2)}\n`;

  try {
    writeFileSync(temporaryPath, serializedConfig, { encoding: 'utf8', mode: 0o600 });
    renameSync(temporaryPath, configFilePath);
  } catch (error) {
    try {
      unlinkSync(temporaryPath);
    } catch (cleanupError) {
      if (cleanupError.code !== 'ENOENT') {
        console.error('Could not remove a temporary config file:', cleanupError);
      }
    }
    throw error;
  }

  return validatedConfig;
}

export function isFeatureEnabled(config, commandName) {
  if (commandName === 'configjson' && !config.botOwnerId) return false;
  return config.features[commandName] === true;
}
