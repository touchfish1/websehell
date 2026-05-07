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
