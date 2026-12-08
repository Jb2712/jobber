#!/usr/bin/env python3
"""Embed src/server/db/migrations/*.sql into migrations.ts so serverless bundles need no filesystem access."""
import glob, os
root = os.path.join(os.path.dirname(__file__), '..', 'src', 'server', 'db')
items = []
for f in sorted(glob.glob(os.path.join(root, 'migrations', '*.sql'))):
    sql = open(f).read()
    assert '`' not in sql and '${' not in sql, f
    items.append('  { id: "%s", sql: `%s` },' % (os.path.basename(f)[:-4], sql))
open(os.path.join(root, 'migrations.ts'), 'w').write(
    '/* Generated from migrations/*.sql — edit the .sql files and run `npm run db:gen` */\n'
    'export const MIGRATIONS: { id: string; sql: string }[] = [\n' + '\n'.join(items) + '\n];\n')
print('migrations.ts written:', len(items))
