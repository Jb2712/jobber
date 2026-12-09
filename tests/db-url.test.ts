import { describe, expect, it } from 'vitest';
import { databaseUrlFrom } from '../src/server/db/client';

const URL_ = 'postgresql://user:p4ss@ep-x-pooler.eu-west-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

describe('databaseUrlFrom', () => {
  it('keeps a plain connection string as it is', () => {
    expect(databaseUrlFrom(URL_)).toBe(URL_);
    expect(databaseUrlFrom('postgres://a:b@localhost:5432/db')).toBe('postgres://a:b@localhost:5432/db');
  });

  it('strips the extra text that copy buttons add', () => {
    expect(databaseUrlFrom(`psql '${URL_}'`)).toBe(URL_);
    expect(databaseUrlFrom(`DATABASE_URL='${URL_}'`)).toBe(URL_);
    expect(databaseUrlFrom(`DATABASE_URL="${URL_}"`)).toBe(URL_);
    expect(databaseUrlFrom(`  ${URL_}\n`)).toBe(URL_);
  });

  it('explains, without echoing the value, when there is no address at all', () => {
    expect(() => databaseUrlFrom('DATABASE_URL')).toThrow(/postgresql:\/\//);
    expect(() => databaseUrlFrom('secret-ish-text')).not.toThrow(/secret-ish-text/);
  });
});
