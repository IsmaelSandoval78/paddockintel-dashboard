// Run: npx ts-node --project scripts/tsconfig.json scripts/correct-item.ts <path-to-json> [--dry-run]
//
// Corrects one published Feed item or article in place and always appends a dated, visible entry to
// its `corrections` (EDITORIAL.md, "Corrections are visible, never silent"). It only updates the
// text fields listed below on the one row it finds; it never inserts or deletes.
//
// Input:
// {
//   "table": "digest_items" | "articles",
//   "slug": "<row slug>",
//   "locale": "en" | "es" | "pt",              // articles only (one row per locale)
//   "replace": [{ "field": "editor_note", "old": "exact text", "new": "replacement" }],
//   "set": { "faq": [...] },                    // whole-field replacement
//   "correction": { "note": "what changed", "note_es": "qué cambió" }  // note_es required for the Feed
// }
// Each `replace.old` must occur exactly once in its field. --dry-run prints the changes without writing.
import * as fs from 'fs';
import * as path from 'path';

function loadEnvLocal() {
  const envPath = path.resolve(__dirname, '../.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].trim().replace(/^"(.*)"$/, '$1');
  }
}
loadEnvLocal();

import { createClient } from '../lib/supabase/server';
import { validateCorrections } from '../lib/corrections';

type Table = 'digest_items' | 'articles';

// Text and data fields a correction may touch. Ids, slugs, dates, status and corrections are not
// on these lists, so a correction can't unpublish, move or rename a row, or rewrite its history.
const EDITABLE: Record<Table, string[]> = {
  digest_items: [
    'headline', 'headline_es', 'our_summary', 'our_summary_es', 'editor_note', 'editor_note_es',
    'editor_take', 'editor_take_es', 'meta_description', 'meta_description_es', 'stats', 'faq',
    'entity_tags', 'source_name', 'source_url',
  ],
  articles: ['title', 'meta_description', 'body_markdown', 'stats', 'sources', 'faq_items', 'charts'],
};

type Input = {
  table: Table;
  slug: string;
  locale?: string;
  replace?: { field: string; old: string; new: string }[];
  set?: Record<string, unknown>;
  correction: { note: string; note_es?: string };
};

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  const filePath = process.argv[2];
  const dryRun = process.argv.includes('--dry-run');
  if (!filePath) fail('Usage: correct-item.ts <path-to-json> [--dry-run]');

  const input: Input = JSON.parse(fs.readFileSync(path.resolve(filePath), 'utf-8'));
  const table = input.table;
  if (table !== 'digest_items' && table !== 'articles') fail('"table" must be "digest_items" or "articles"');
  if (!input.slug) fail('"slug" is required');
  if (table === 'articles' && !input.locale) fail('"locale" is required for articles');
  const replace = input.replace ?? [];
  const set = input.set ?? {};
  if (!replace.length && !Object.keys(set).length) fail('Nothing to change: give "replace" and/or "set"');
  for (const field of [...replace.map((r) => r.field), ...Object.keys(set)]) {
    if (!EDITABLE[table].includes(field)) fail(`"${field}" is not a field a correction may change in ${table}`);
  }
  let newEntry;
  try {
    [newEntry] = validateCorrections(
      [{ date: new Date().toISOString(), ...input.correction }],
      `${table}/${input.slug}`,
      table === 'digest_items',
    );
  } catch (e) {
    fail((e as Error).message);
  }

  const supabase = createClient();
  let query = supabase.from(table).select('*').eq('slug', input.slug);
  if (table === 'articles') query = query.eq('locale', input.locale!);
  const { data: rows, error } = await query;
  if (error) fail(`Read failed: ${error.message}`);
  if (!rows || rows.length !== 1) fail(`Expected exactly one row for ${input.slug}, found ${rows?.length ?? 0}`);
  const row = rows[0] as Record<string, unknown> & { id: string };

  const update: Record<string, unknown> = { ...set };
  for (const { field, old, new: next } of replace) {
    const current = (update[field] ?? row[field]) as unknown;
    if (typeof current !== 'string') fail(`${field} is not text; use "set" for it`);
    const count = current.split(old).length - 1;
    if (count !== 1) fail(`${field}: the old text occurs ${count} times, expected exactly once`);
    update[field] = current.replace(old, () => next);
  }
  const existing = Array.isArray(row.corrections) ? row.corrections : [];
  update.corrections = [...existing, newEntry];
  if (table === 'articles') update.updated_at = new Date().toISOString();

  for (const [field, value] of Object.entries(update)) {
    if (field === 'corrections' || field === 'updated_at') continue;
    console.log(`--- ${field}\n- ${JSON.stringify(row[field])}\n+ ${JSON.stringify(value)}`);
  }
  console.log(`+ corrections: ${JSON.stringify(newEntry)}`);
  if (dryRun) return console.log('Dry run: nothing written.');

  const { error: updateErr } = await supabase.from(table).update(update).eq('id', row.id);
  if (updateErr) fail(`Update failed: ${updateErr.message}`);
  console.log(`Corrected ${table}/${input.slug}${input.locale ? ` (${input.locale})` : ''}`);
}

main();
