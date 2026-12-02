import { expect, test } from "bun:test";
import { feedUrlsOf, headlineOfEvent } from "./news";

const FEEDS = new Map([["https://news.example/top.xml", "event.top_news"]]);

test("知らせの中身: どのフィードの物か分からない・見出しが無い物は捨てる。長すぎる物は切る", () => {
  expect(headlineOfEvent({ title: "記事", feed_url: "https://other.example/" }, FEEDS)).toBeNull();
  expect(headlineOfEvent({ feed_url: "https://news.example/top.xml" }, FEEDS)).toBeNull();
  expect(headlineOfEvent("記事", FEEDS)).toBeNull();
  expect(headlineOfEvent(null, FEEDS)).toBeNull();

  const long = headlineOfEvent(
    {
      title: "あ".repeat(600),
      description: "い".repeat(9000),
      source: { title: "う".repeat(200) },
      published: "読めない時",
      feed_url: "https://news.example/top.xml",
    },
    FEEDS,
  );
  expect(long?.title).toHaveLength(500);
  expect(long?.description).toHaveLength(8000);
  expect(long?.source).toHaveLength(100);
  expect(long?.publishedAt).toBeNull();
});

test("登録簿から、フィードの URL → エンティティを作る。feedreader の物だけ・形の違う物は捨てる", () => {
  const devices = [
    { id: "d1", configuration_url: "https://news.example/top.xml" },
    { id: "d2", configuration_url: "http://camera.local/" },
    { id: "d3", configuration_url: null },
    "壊れた物",
  ];
  const entities = [
    { entity_id: "event.top_news", platform: "feedreader", device_id: "d1" },
    { entity_id: "camera.x", platform: "onvif", device_id: "d2" },
    { entity_id: "event.no_url", platform: "feedreader", device_id: "d3" },
    { entity_id: "event.no_device", platform: "feedreader", device_id: null },
    null,
  ];
  expect([...feedUrlsOf(devices, entities)]).toEqual([
    ["https://news.example/top.xml", "event.top_news"],
  ]);
  expect(feedUrlsOf("壊れた物", undefined).size).toBe(0);
});
