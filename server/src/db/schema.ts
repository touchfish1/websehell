import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

export const connections = sqliteTable('connections', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  host: text('host').notNull(),
  port: integer('port').notNull().default(22),
  username: text('username').notNull(),
  authType: text('auth_type', { enum: ['password', 'key'] }).notNull(),
  keyId: text('key_id'),
  passwordEncrypted: text('password_encrypted'),
  groupName: text('group_name').default('Default'),
  isPinned: integer('is_pinned').default(0),
  sortOrder: integer('sort_order').default(0),
  groupColor: text('group_color'),
  groupIcon: text('group_icon'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const sshKeys = sqliteTable('ssh_keys', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  privateKeyEncrypted: text('private_key_encrypted').notNull(),
  createdAt: text('created_at').notNull(),
})

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

export const databaseConnections = sqliteTable('database_connections', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type', { enum: ['mysql', 'postgresql', 'redis'] }).notNull().default('mysql'),
  host: text('host').notNull(),
  port: integer('port').notNull().default(3306),
  username: text('username').notNull(),
  passwordEncrypted: text('password_encrypted'),
  defaultDatabase: text('default_database'),
  sshConnectionId: text('ssh_connection_id'),
  groupName: text('group_name').default('Default'),
  sortOrder: integer('sort_order').default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})
