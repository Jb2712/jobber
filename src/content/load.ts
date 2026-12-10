import fs from 'node:fs';
import path from 'node:path';
import { QuestionFileSchema, type ContentQuestion } from './schema';
import type { NameSet } from '../game/matcher';

export const CONTENT_DIR = path.join(process.cwd(), 'content');

export interface LoadedFile {
  file: string;
  questions: ContentQuestion[];
  errors: string[];
}

export function loadQuestionFiles(dir = path.join(CONTENT_DIR, 'questions')): LoadedFile[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const file = path.join(dir, f);
      try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        const parsed = QuestionFileSchema.safeParse(raw);
        if (!parsed.success) {
          return {
            file: f,
            questions: [],
            errors: parsed.error.issues.slice(0, 25).map((i) => {
              const qi = typeof i.path[0] === 'number' ? raw[i.path[0]]?.id : undefined;
              return `${qi ? `[${qi}] ` : ''}${i.path.join('.')}: ${i.message}`;
            }),
          };
        }
        return { file: f, questions: parsed.data, errors: [] };
      } catch (e) {
        return { file: f, questions: [], errors: [`invalid JSON: ${(e as Error).message}`] };
      }
    });
}

export function loadAllQuestions(): ContentQuestion[] {
  return loadQuestionFiles().flatMap((f) => f.questions);
}

/** Extra known names that are not answers anywhere (improves rejection of near-miss names). */
export function loadDistractors(): NameSet[] {
  const file = path.join(CONTENT_DIR, 'distractors.json');
  if (!fs.existsSync(file)) return [];
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { key: string; name: string; aliases?: string[] }[];
  return raw.map((d) => ({ entityKey: d.key, canonical: d.name, names: d.aliases ?? [] }));
}

/** The planned daily lineup (content/lineup.json), as date → question ids. Empty if there is none. */
export function loadLineup(): Record<string, string[]> {
  const file = path.join(CONTENT_DIR, 'lineup.json');
  if (!fs.existsSync(file)) return {};
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { shows: { date: string; questions: string[] }[] };
  return Object.fromEntries(raw.shows.map((s) => [s.date, s.questions]));
}

/** Questions seen in testing (lineup.json `held`): kept for daily shows, but dealt only when nothing else fits. */
export function loadHeldQuestions(): Set<string> {
  const file = path.join(CONTENT_DIR, 'lineup.json');
  if (!fs.existsSync(file)) return new Set();
  return new Set((JSON.parse(fs.readFileSync(file, 'utf8')) as { held?: string[] }).held ?? []);
}
