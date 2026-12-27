#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/f3ae51ee171976eaae40dd877ab5efba2c184a2f2dabd332948be9a6accf30f3/contract';
import startContract from '../../snapshots/f3ae51ee171976eaae40dd877ab5efba2c184a2f2dabd332948be9a6accf30f3/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/fcaef2c2be79bee7d50a1901ad5effb31b86e90642d933773a669b4ad3d9dd2b/contract';
import endContract from '../../snapshots/fcaef2c2be79bee7d50a1901ad5effb31b86e90642d933773a669b4ad3d9dd2b/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.setNotNull({ schema: 'public', table: 'ai_search_log', column: 'keywords' }),
      this.setNotNull({ schema: 'public', table: 'ai_search_log', column: 'meme_ids' }),
      this.setNotNull({ schema: 'public', table: 'category', column: 'keywords' }),
      this.setNotNull({ schema: 'public', table: 'category_translation', column: 'keywords' }),
      this.setNotNull({ schema: 'public', table: 'export_rate', column: 'windows_left' }),
      this.setNotNull({ schema: 'public', table: 'export_rate', column: 'windows_started_at' }),
      this.setNotNull({ schema: 'public', table: 'meme', column: 'keywords' }),
      this.setNotNull({ schema: 'public', table: 'meme_translation', column: 'keywords' }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'ai_search_log',
        constraint: 'ai_search_log_keywords_elem_not_null_f10c6f3f',
        expression: sql`array_position("keywords", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'ai_search_log',
        constraint: 'ai_search_log_meme_ids_elem_not_null_e655d80c',
        expression: sql`array_position("meme_ids", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'category',
        constraint: 'category_keywords_elem_not_null_f10c6f3f',
        expression: sql`array_position("keywords", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'category_translation',
        constraint: 'category_translation_keywords_elem_not_null_f10c6f3f',
        expression: sql`array_position("keywords", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'export_rate',
        constraint: 'export_rate_windows_left_elem_not_null_e5e4c6e7',
        expression: sql`array_position("windows_left", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'export_rate',
        constraint: 'export_rate_windows_started_at_elem_not_null_2c3d05c0',
        expression: sql`array_position("windows_started_at", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'meme',
        constraint: 'meme_keywords_elem_not_null_f10c6f3f',
        expression: sql`array_position("keywords", NULL) IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'meme_translation',
        constraint: 'meme_translation_keywords_elem_not_null_f10c6f3f',
        expression: sql`array_position("keywords", NULL) IS NULL`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
