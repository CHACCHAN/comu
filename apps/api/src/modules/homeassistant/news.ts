// HA の feedreader（RSS・Atom のフィードを読む連携）を、外へ渡す形に直す所。
// - 一覧: feedreader の event.* のエンティティ（属性 event_types に feedreader がある物）。1 つのフィードに 1 つ
// - 記事は、2 つの道で届く。どちらも、決めた所（見出し・説明・書いた所・時）だけを取り出し、長さを切る。リンクは渡さない
//   1. HA の知らせ（subscribe_events の feedreader）: 新しい記事ごとに 1 つ。中身の `feed_url` で、どのフィードの物かを
//      見分ける（feedreader の機器は、configuration_url にフィードの URL を持つ）。購読には、管理者のトークンが要る
//   2. event.* のエンティティの状態: そのフィードの、いちばん新しい記事 1 つだけ（属性 title・description）。どのトークンでも読める
// - HA の答えの形が違っても、落ちない（読めない物は、捨てる）
import type { HassEntity, HassEntityStates } from "home-assistant-js-websocket";
import type { HomeAssistantFeed, HomeAssistantHeadline } from "./types";

/** feedreader の連携の名前（知らせの種類・エンティティの platform・event_types）。 */
export const FEEDREADER = "feedreader";

const MAX_TITLE = 500;
const MAX_DESCRIPTION = 8000;
const MAX_SOURCE = 100;

/** 使えないフィードの状態。unknown は、まだ記事が 1 つも来ていないだけ（使える）。 */
const UNAVAILABLE = "unavailable";

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** 空でない字（長すぎる物は、切る）。字でなければ null。 */
function textOf(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text === "" ? null : text.slice(0, max);
}

/** feedreader のフィードの、event.* のエンティティか。 */
export function isFeed(entity: HassEntity): boolean {
  if (!entity.entity_id.startsWith("event.")) return false;
  const types: unknown = entity.attributes.event_types;
  return Array.isArray(types) && types.includes(FEEDREADER);
}

/** HA のエンティティから、フィードの一覧を作る（名前の順）。 */
export function newsFeedsOf(entities: HassEntityStates): HomeAssistantFeed[] {
  return Object.values(entities)
    .filter(isFeed)
    .map((entity) => ({
      entityId: entity.entity_id,
      name: textOf(entity.attributes.friendly_name, MAX_SOURCE) ?? entity.entity_id,
      available: entity.state !== UNAVAILABLE,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "ja") || a.entityId.localeCompare(b.entityId));
}

/** フィードのエンティティが言う、いちばん新しい記事。記事が無い・使えない時は null。 */
export function headlineOfEntity(entity: HassEntity): HomeAssistantHeadline | null {
  if (!isFeed(entity) || entity.state === UNAVAILABLE) return null;
  const title = textOf(entity.attributes.title, MAX_TITLE);
  if (title === null) return null;
  return {
    feedEntityId: entity.entity_id,
    title,
    description:
      textOf(entity.attributes.description, MAX_DESCRIPTION) ??
      textOf(entity.attributes.content, MAX_DESCRIPTION),
    source: null,
    publishedAt: null,
  };
}

/**
 * feedreader の知らせの中身（feedparser の記事。`feed_url` が付く）から、記事を取り出す。
 * どのフィードの物か分からない（`feedUrls` に無い）・見出しが無い時は null。
 */
export function headlineOfEvent(
  data: unknown,
  feedUrls: ReadonlyMap<string, string>,
): HomeAssistantHeadline | null {
  const entry = recordOf(data);
  const url = textOf(entry?.feed_url, 2000);
  const feedEntityId = url === null ? undefined : feedUrls.get(url);
  if (entry === null || feedEntityId === undefined) return null;
  const title = textOf(entry.title, MAX_TITLE);
  if (title === null) return null;
  const published = textOf(entry.published, 100) ?? textOf(entry.updated, 100);
  const time = published === null ? Number.NaN : Date.parse(published);
  return {
    feedEntityId,
    title,
    description:
      textOf(entry.summary, MAX_DESCRIPTION) ?? textOf(entry.description, MAX_DESCRIPTION),
    // Google ニュースなどは、記事ごとに、書いた所（<source>）を付ける
    source: textOf(recordOf(entry.source)?.title, MAX_SOURCE),
    publishedAt: Number.isNaN(time) ? null : new Date(time).toISOString(),
  };
}

/**
 * 登録簿から、フィードの URL → そのフィードの event.* のエンティティ を作る。
 * feedreader の機器は、configuration_url にフィードの URL を持つ（HA 2026.11 で確かめた）。
 */
export function feedUrlsOf(deviceEntries: unknown, entityEntries: unknown): Map<string, string> {
  const urlOfDevice = new Map<string, string>();
  for (const raw of Array.isArray(deviceEntries) ? deviceEntries : []) {
    const device = recordOf(raw);
    const id = textOf(device?.id, 200);
    const url = textOf(device?.configuration_url, 2000);
    if (id !== null && url !== null) urlOfDevice.set(id, url);
  }
  const feeds = new Map<string, string>();
  for (const raw of Array.isArray(entityEntries) ? entityEntries : []) {
    const entity = recordOf(raw);
    const entityId = textOf(entity?.entity_id, 255);
    const deviceId = textOf(entity?.device_id, 200);
    if (
      entity?.platform !== FEEDREADER ||
      entityId === null ||
      !entityId.startsWith("event.") ||
      deviceId === null
    ) {
      continue;
    }
    const url = urlOfDevice.get(deviceId);
    if (url !== undefined) feeds.set(url, entityId);
  }
  return feeds;
}
