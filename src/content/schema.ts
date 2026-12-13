import { z } from 'zod';
import { CATEGORIES, THEMES } from '../game/config';

export const TierKeySchema = z.enum(['jobber', 'undercard', 'midcarder', 'main-eventer', 'world-champion', 'hall-of-famer']);

export const SourceSchema = z.object({
  url: z.string().url(),
  title: z.string().min(3),
  accessed: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const AnswerSchema = z.object({
  /** Canonical display name, e.g. "Dean Douglas". */
  name: z.string().min(1),
  /** Other names accepted for THIS question (ring names, real name, nicknames, abbreviations, common misspellings). */
  aliases: z.array(z.string().min(1)).default([]),
  /** English Wikipedia article title for the entity (identity + popularity signal). Omit if none exists. */
  wiki: z.string().min(1).optional(),
  /** Optional stable entity key when no Wikipedia article exists or to disambiguate. */
  key: z.string().regex(/^[a-z0-9-]+$/).optional(),
  /** Editorial rarity estimate (how few players would think of it). */
  est: TierKeySchema,
  /** Final hard override set by an editor after review. Takes priority over computed rarity. */
  tier: TierKeySchema.optional(),
  /** If true, only `name` + `aliases` listed here are accepted (gimmick-specific questions). */
  strict: z.boolean().optional(),
  /** Private editorial note (never shown before the show is complete). */
  note: z.string().optional(),
});

export const QuestionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/).min(3).max(80),
  text: z.string().min(10).max(140),
  /** Short scope line shown under the question during play. */
  scope: z.string().min(5).max(160),
  /** Full explanation of what counts, shown after the show. */
  explanation: z.string().min(10).max(600),
  category: z.enum(Object.keys(CATEGORIES) as [keyof typeof CATEGORIES, ...(keyof typeof CATEGORIES)[]]),
  themes: z.array(z.enum(Object.keys(THEMES) as [keyof typeof THEMES, ...(keyof typeof THEMES)[]])).default([]),
  /** 1 = almost everyone can name one, 5 = only hardcore fans can name any. */
  difficulty: z.number().int().min(1).max(5),
  /** Historical cutoff date (ISO) for open-ended lists, or null for closed history. */
  cutoff: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  /** retired: taken out of rotation (never dealt again); shows that already ran it keep their copy. */
  status: z.enum(['verified', 'draft', 'retired']),
  sources: z.array(SourceSchema).min(1),
  verification: z.object({
    method: z.string().min(5),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    by: z.string().min(2),
  }),
  answers: z.array(AnswerSchema).min(5),
});

export const QuestionFileSchema = z.array(QuestionSchema);

export type ContentAnswer = z.infer<typeof AnswerSchema>;
export type ContentQuestion = z.infer<typeof QuestionSchema>;
