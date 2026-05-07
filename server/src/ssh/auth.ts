import { ConnectConfig } from 'ssh2'

export interface SSHCredentials {
  host: string
  port: number
  username: string
  password?: string
  privateKey?: string
  passphrase?: string
}

export function buildConnectConfig(creds: SSHCredentials): ConnectConfig {
  const config: ConnectConfig = {
    host: creds.host,
    port: creds.port,
    username: creds.username,
    readyTimeout: 10000,
    keepaliveInterval: 10000,
    keepaliveCountMax: 3,
  }

  if (creds.password) {
    config.password = creds.password
  }

  if (creds.privateKey) {
    config.privateKey = creds.privateKey
    if (creds.passphrase) {
      config.passphrase = creds.passphrase
    }
  }

  return config
}
