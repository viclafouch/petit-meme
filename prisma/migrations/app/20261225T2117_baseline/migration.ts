#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/f3ae51ee171976eaae40dd877ab5efba2c184a2f2dabd332948be9a6accf30f3/contract';
import endContract from '../../snapshots/f3ae51ee171976eaae40dd877ab5efba2c184a2f2dabd332948be9a6accf30f3/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'ActivityEventType',
        members: [
          'VIEW',
          'DOWNLOAD',
          'SHARE',
          'GENERATION',
          'AI_SEARCH',
          'BOOKMARK_ADDED',
          'SIGNUP',
          'SUBSCRIPTION',
          'EXPORT_BLOCKED',
        ],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'UserLocale',
        members: ['fr', 'en'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'category_family',
        members: ['MOOD', 'REPLY', 'THEME', 'SOURCE'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'meme_content_locale',
        members: ['FR', 'EN', 'UNIVERSAL'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'meme_export_format',
        members: ['mp4', 'mp3'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'meme_fill_status',
        members: ['NONE', 'WAITING', 'RUNNING', 'FILLED', 'FAILED'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'meme_status',
        members: ['PENDING', 'PUBLISHED', 'REJECTED', 'ARCHIVED'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'meme_submission_status',
        members: ['PENDING', 'APPROVED', 'REJECTED'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'meme_submission_url_type',
        members: ['TWEET', 'YOUTUBE'],
      }),
      this.createTable({
        schema: 'public',
        table: 'account',
        columns: [
          col('access_token', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('access_token_expires_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('account_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id_token', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('password', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('provider_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('refresh_token', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('refresh_token_expires_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('scope', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('user_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'activity_event',
        columns: [
          col('country', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('dedup_key', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('format', '"meme_export_format"', {
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'meme_export_format' } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ip_address', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('meme_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('metadata', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
          col('type', '"ActivityEventType"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'ActivityEventType' } },
          }),
          col('user_agent', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'admin_audit_log',
        columns: [
          col('acting_admin_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('metadata', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
          col('target_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('target_type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'ai_search_log',
        columns: [
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('keywords', 'text[]', { codecRef: { codecId: 'pg/text@1', many: true } }),
          col('locale', '"UserLocale"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'UserLocale' } },
          }),
          col('meme_ids', 'text[]', { codecRef: { codecId: 'pg/text@1', many: true } }),
          col('prompt', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('result_count', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('user_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'category',
        columns: [
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('emoji', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('family', '"category_family"', {
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'category_family' } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('keywords', 'text[]', {
            default: lit([]),
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('slug', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'category_translation',
        columns: [
          col('category_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('keywords', 'text[]', {
            default: lit([]),
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('locale', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'export_rate',
        columns: [
          col('blocked_until', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('day_count', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('day_started_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('last_strike_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('strikes', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('windows_left', 'int4[]', { codecRef: { codecId: 'pg/int4@1', many: true } }),
          col('windows_started_at', 'timestamp(3)[]', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 }, many: true },
          }),
        ],
        constraints: [primaryKey(['key'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'meme',
        columns: [
          col('content_locale', '"meme_content_locale"', {
            notNull: true,
            default: lit('FR'),
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'meme_content_locale' } },
          }),
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('download_count', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('fill_attempts', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('fill_doubt', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('fill_status', '"meme_fill_status"', {
            notNull: true,
            default: lit('NONE'),
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'meme_fill_status' } },
          }),
          col('fill_suggestion', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('keywords', 'text[]', {
            default: lit([]),
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('published_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('share_count', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('status', '"meme_status"', {
            notNull: true,
            default: lit('PUBLISHED'),
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'meme_status' } },
          }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('tweet_url', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('video_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('view_count', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'meme_action_daily',
        columns: [
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('count', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('day', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('meme_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'meme_category',
        columns: [
          col('category_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('meme_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['meme_id', 'category_id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'meme_submission',
        columns: [
          col('admin_note', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('content_locale', '"meme_content_locale"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'meme_content_locale' } },
          }),
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('meme_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', '"meme_submission_status"', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'meme_submission_status' } },
          }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('url', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('url_type', '"meme_submission_url_type"', {
            notNull: true,
            codecRef: {
              codecId: 'pg/enum@1',
              typeParams: { typeName: 'meme_submission_url_type' },
            },
          }),
          col('user_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'meme_translation',
        columns: [
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', {
            notNull: true,
            default: lit(''),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('keywords', 'text[]', {
            default: lit([]),
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('locale', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('meme_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'meme_view_daily',
        columns: [
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('day', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('meme_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('viewer_key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('watch_ms', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'rate_limit',
        columns: [
          col('count', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('last_request', 'int8', { notNull: true, codecRef: { codecId: 'pg/int8number@1' } }),
          col('window_start', 'int8', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/int8number@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'recommend_cache',
        columns: [
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('data', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('expires_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['key'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'sent_email',
        columns: [
          col('idempotency_key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('sent_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['idempotency_key'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'session',
        columns: [
          col('created_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('expires_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('impersonated_by', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('ip_address', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('token', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('user_agent', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'studio_generation',
        columns: [
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('meme_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'subscription',
        columns: [
          col('billing_interval', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('cancel_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('cancel_at_period_end', 'bool', { codecRef: { codecId: 'pg/bool@1' } }),
          col('canceled_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('ended_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('period_end', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('period_start', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('plan', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reference_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('seats', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('stripe_customer_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('stripe_schedule_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('stripe_subscription_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('trial_end', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('trial_start', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'user',
        columns: [
          col('ban_expires', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('ban_reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('banned', 'bool', { codecRef: { codecId: 'pg/bool@1' } }),
          col('created_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('email_verified', 'bool', { notNull: true, codecRef: { codecId: 'pg/bool@1' } }),
          col('generation_count', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('image', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('is_anonymized', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('last_active_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('locale', '"UserLocale"', {
            notNull: true,
            default: lit('fr'),
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'UserLocale' } },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('premium_granted_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('privacy_accepted_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('provider_avatar', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('stripe_customer_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('terms_accepted_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('updated_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('verification_email_count', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('verification_email_window_start', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('verification_reminder_sent', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'user_bookmark',
        columns: [
          col('created_at', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('meme_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'verification',
        columns: [
          col('created_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('expires_at', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('identifier', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('value', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'video',
        columns: [
          col('bunny_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('bunny_status', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('duration', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('height', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('width', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'account',
        index: 'account_user_id_idx',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'activity_event',
        index: 'activity_event_created_at_idx',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'activity_event',
        index: 'activity_event_dedup_key_key',
        columns: ['dedup_key'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'activity_event',
        index: 'activity_event_ip_address_created_at_idx',
        columns: ['ip_address', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'activity_event',
        index: 'activity_event_type_created_at_idx',
        columns: ['type', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'activity_event',
        index: 'activity_event_user_id_created_at_idx',
        columns: ['user_id', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'admin_audit_log',
        index: 'admin_audit_log_acting_admin_id_idx',
        columns: ['acting_admin_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'admin_audit_log',
        index: 'admin_audit_log_created_at_idx',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ai_search_log',
        index: 'ai_search_log_created_at_idx',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ai_search_log',
        index: 'ai_search_log_user_id_created_at_idx',
        columns: ['user_id', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'category',
        index: 'category_created_at_idx',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'category',
        index: 'category_slug_key',
        columns: ['slug'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'category_translation',
        index: 'category_translation_category_id_locale_key',
        columns: ['category_id', 'locale'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'export_rate',
        index: 'export_rate_updated_at_idx',
        columns: ['updated_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme',
        index: 'meme_status_content_locale_idx',
        columns: ['status', 'content_locale'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme',
        index: 'meme_status_idx',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme',
        index: 'meme_status_published_at_idx',
        columns: ['status', 'published_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme',
        index: 'meme_status_view_count_idx',
        columns: ['status', 'view_count'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme',
        index: 'meme_tweet_url_key',
        columns: ['tweet_url'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme',
        index: 'meme_video_id_key',
        columns: ['video_id'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_action_daily',
        index: 'meme_action_daily_day_action_meme_id_idx',
        columns: ['day', 'action', 'meme_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_action_daily',
        index: 'meme_action_daily_meme_id_day_action_key',
        columns: ['meme_id', 'day', 'action'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_category',
        index: 'meme_category_category_id_idx',
        columns: ['category_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_submission',
        index: 'meme_submission_status_created_at_idx',
        columns: ['status', { name: 'created_at', direction: 'desc' }],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_submission',
        index: 'meme_submission_status_idx',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_submission',
        index: 'meme_submission_url_key',
        columns: ['url'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_submission',
        index: 'meme_submission_user_id_idx',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_submission',
        index: 'meme_submission_user_id_status_idx',
        columns: ['user_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_translation',
        index: 'meme_translation_meme_id_locale_key',
        columns: ['meme_id', 'locale'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_view_daily',
        index: 'meme_view_daily_day_idx',
        columns: ['day'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_view_daily',
        index: 'meme_view_daily_day_meme_id_idx',
        columns: ['day', 'meme_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_view_daily',
        index: 'meme_view_daily_meme_id_day_idx',
        columns: ['meme_id', 'day'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_view_daily',
        index: 'meme_view_daily_meme_id_viewer_key_day_key',
        columns: ['meme_id', 'viewer_key', 'day'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'meme_view_daily',
        index: 'meme_view_daily_viewer_key_day_idx',
        columns: ['viewer_key', 'day'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'rate_limit',
        index: 'rate_limit_key_key',
        columns: ['key'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'rate_limit',
        index: 'rate_limit_last_request_idx',
        columns: ['last_request'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'recommend_cache',
        index: 'recommend_cache_expires_at_idx',
        columns: ['expires_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'sent_email',
        index: 'sent_email_sent_at_idx',
        columns: ['sent_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'session',
        index: 'session_token_key',
        columns: ['token'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'session',
        index: 'session_user_id_idx',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'studio_generation',
        index: 'studio_generation_created_at_idx',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'studio_generation',
        index: 'studio_generation_meme_id_created_at_idx',
        columns: ['meme_id', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'studio_generation',
        index: 'studio_generation_user_id_created_at_idx',
        columns: ['user_id', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'subscription',
        index: 'subscription_reference_id_status_idx',
        columns: ['reference_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'subscription',
        index: 'subscription_status_idx',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'user',
        index: 'user_created_at_idx',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'user',
        index: 'user_email_key',
        columns: ['email'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'user_bookmark',
        index: 'user_bookmark_created_at_idx',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'user_bookmark',
        index: 'user_bookmark_created_at_meme_id_idx',
        columns: ['created_at', 'meme_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'user_bookmark',
        index: 'user_bookmark_meme_id_idx',
        columns: ['meme_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'user_bookmark',
        index: 'user_bookmark_user_id_idx',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'user_bookmark',
        index: 'user_bookmark_user_id_meme_id_key',
        columns: ['user_id', 'meme_id'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'video',
        index: 'video_bunny_id_key',
        columns: ['bunny_id'],
        extras: { unique: true },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'account',
        foreignKey: {
          name: 'account_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'user', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'activity_event',
        foreignKey: {
          name: 'activity_event_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'user', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'activity_event',
        foreignKey: {
          name: 'activity_event_meme_id_fkey',
          columns: ['meme_id'],
          references: { schema: 'public', table: 'meme', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'admin_audit_log',
        foreignKey: {
          name: 'admin_audit_log_acting_admin_id_fkey',
          columns: ['acting_admin_id'],
          references: { schema: 'public', table: 'user', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ai_search_log',
        foreignKey: {
          name: 'ai_search_log_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'user', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'category_translation',
        foreignKey: {
          name: 'category_translation_category_id_fkey',
          columns: ['category_id'],
          references: { schema: 'public', table: 'category', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meme',
        foreignKey: {
          name: 'meme_video_id_fkey',
          columns: ['video_id'],
          references: { schema: 'public', table: 'video', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meme_action_daily',
        foreignKey: {
          name: 'meme_action_daily_meme_id_fkey',
          columns: ['meme_id'],
          references: { schema: 'public', table: 'meme', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meme_category',
        foreignKey: {
          name: 'meme_category_category_id_fkey',
          columns: ['category_id'],
          references: { schema: 'public', table: 'category', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meme_category',
        foreignKey: {
          name: 'meme_category_meme_id_fkey',
          columns: ['meme_id'],
          references: { schema: 'public', table: 'meme', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meme_submission',
        foreignKey: {
          name: 'meme_submission_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'user', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meme_submission',
        foreignKey: {
          name: 'meme_submission_meme_id_fkey',
          columns: ['meme_id'],
          references: { schema: 'public', table: 'meme', columns: ['id'] },
          onDelete: 'setNull',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meme_translation',
        foreignKey: {
          name: 'meme_translation_meme_id_fkey',
          columns: ['meme_id'],
          references: { schema: 'public', table: 'meme', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'meme_view_daily',
        foreignKey: {
          name: 'meme_view_daily_meme_id_fkey',
          columns: ['meme_id'],
          references: { schema: 'public', table: 'meme', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'session',
        foreignKey: {
          name: 'session_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'user', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'studio_generation',
        foreignKey: {
          name: 'studio_generation_meme_id_fkey',
          columns: ['meme_id'],
          references: { schema: 'public', table: 'meme', columns: ['id'] },
          onDelete: 'setNull',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'studio_generation',
        foreignKey: {
          name: 'studio_generation_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'user', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'user_bookmark',
        foreignKey: {
          name: 'user_bookmark_meme_id_fkey',
          columns: ['meme_id'],
          references: { schema: 'public', table: 'meme', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'user_bookmark',
        foreignKey: {
          name: 'user_bookmark_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'user', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
