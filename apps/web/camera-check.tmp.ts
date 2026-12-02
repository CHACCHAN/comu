// 一度だけの確かめ（消す）: 入口の URL（Caddy）を通して、開発のカメラの映像が、何度開いても映るか・長く映し続けても止まらないかを測る。
import { type Browser, chromium, type Page } from "@playwright/test";

const origin = process.env.PUBLIC_ORIGIN;
if (!origin) throw new Error("PUBLIC_ORIGIN が無い");
const { host } = new URL(origin);
const mask = (text: string) => text.replace(/\d{1,3}(\.\d{1,3}){3}/g, "<IP>");
const ROOM = "リビング";
const CAMERA = "テスト用 カメラ";
const WARM = Number(process.env.WARM ?? 15);
const COLD = Number(process.env.COLD ?? 5);
const LONG_S = Number(process.env.LONG_S ?? 300);
const log = (...parts: unknown[]) =>
  console.log(new Date().toISOString().slice(11, 19), ...parts.map((p) => mask(typeof p === "string" ? p : JSON.stringify(p))));

const browser = await chromium.launch({
  args: [`--host-resolver-rules=MAP ${host} caddy:8443`, "--disable-features=WebRtcHideLocalIpsWithMdns"],
});

async function openPage(b: Browser, width: number, height: number): Promise<Page> {
  const context = await b.newContext({ baseURL: origin, ignoreHTTPSErrors: true, viewport: { width, height } });
  await context.addInitScript(() => {
    const Original = window.RTCPeerConnection;
    const all: RTCPeerConnection[] = [];
    (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs = all;
    window.RTCPeerConnection = class extends Original {
      constructor(...args: ConstructorParameters<typeof RTCPeerConnection>) {
        super(...args);
        all.push(this);
      }
    } as typeof RTCPeerConnection;
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => log("pageerror", String(error)));
  page.on("response", (response) => {
    if (response.url().includes("/webrtc") && response.status() !== 200) log("webrtc の返事", response.status());
  });
  await page.goto("/");
  await page.getByRole("link", { name: /^ログイン/ }).click();
  await page.getByRole("link", { name: /^管理者/ }).click();
  await page.getByRole("heading", { name: "ホーム", level: 1 }).waitFor();
  await page.getByRole("navigation", { name: "行き先" }).getByRole("button", { name: "部屋", exact: true }).click();
  await page.getByRole("list", { name: "部屋" }).getByRole("button", { name: ROOM, exact: true }).click();
  await page.getByRole("heading", { name: ROOM, level: 1, exact: true }).waitFor();
  return page;
}

type Sample = {
  live: boolean;
  status: string | null;
  frames?: number;
  freezes?: number;
  freezeSec?: number;
  lost?: number;
  fps?: number;
  size?: string;
  route?: string;
  conn?: string;
};

function sample(page: Page): Promise<Sample> {
  return page.evaluate(async () => {
    const video = document.querySelector("figure video") as HTMLVideoElement | null;
    const status = document.querySelector("figure [role=status]")?.textContent ?? null;
    const live = video !== null && video.videoWidth > 0 && !video.paused && video.readyState >= 2;
    const pcs = (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs;
    const pc = pcs.at(-1);
    const out: Record<string, unknown> = { live, status };
    if (pc && pc.connectionState !== "closed") {
      const report = await pc.getStats();
      for (const stat of report.values()) {
        if (stat.type === "inbound-rtp" && stat.kind === "video") {
          out.frames = stat.framesDecoded;
          out.freezes = stat.freezeCount;
          out.freezeSec = stat.totalFreezesDuration;
          out.lost = stat.packetsLost;
          out.fps = stat.framesPerSecond;
          out.size = `${stat.frameWidth}x${stat.frameHeight}`;
        }
        if (stat.type === "candidate-pair" && stat.state === "succeeded" && stat.nominated) {
          const remote = report.get(stat.remoteCandidateId);
          out.route = `${remote?.candidateType}/${remote?.protocol} ${remote?.address}:${remote?.port}`;
        }
      }
      out.conn = pc.connectionState;
    }
    return out as Sample;
  });
}

/** 「映す」を押してから、映るか、映せないと出るまで。 */
async function open(page: Page): Promise<{ ok: boolean; ms: number; detail: string }> {
  await page.getByRole("button", { name: `カメラ「${CAMERA}」を映す`, exact: true }).click();
  const start = Date.now();
  while (Date.now() - start < 40_000) {
    const s = await sample(page);
    if (s.live) return { ok: true, ms: Date.now() - start, detail: s.route ?? "" };
    if (s.status && /映せませんでした|止まりました|いまは映せません|映せません/.test(s.status))
      return { ok: false, ms: Date.now() - start, detail: s.status };
    await page.waitForTimeout(100);
  }
  return { ok: false, ms: Date.now() - start, detail: "40 秒たっても映らない" };
}

async function close(page: Page): Promise<void> {
  await page.getByRole("main").getByRole("button", { name: `${ROOM}に戻る`, exact: true }).click();
  await page.getByRole("heading", { name: ROOM, level: 1, exact: true }).waitFor();
}

/** 映っている間、frames が増え続けるか（hold 秒）。 */
async function hold(page: Page, seconds: number, every = 1): Promise<{ frames: number; stalls: number; last: Sample }> {
  let before = (await sample(page)).frames ?? 0;
  const first = before;
  let stalls = 0;
  let last = await sample(page);
  for (let t = 0; t < seconds; t += every) {
    await page.waitForTimeout(every * 1000);
    last = await sample(page);
    if (!last.live || (last.frames ?? 0) <= before) stalls++;
    before = last.frames ?? before;
  }
  return { frames: (last.frames ?? 0) - first, stalls, last };
}

const results: { kind: string; ok: boolean; ms: number; detail: string; frames?: number; stalls?: number }[] = [];
const page = await openPage(browser, 1280, 800);

log(`開け閉め（すぐ次）: ${WARM} 回`);
for (let i = 0; i < WARM; i++) {
  const r = await open(page);
  let h: { frames: number; stalls: number } | undefined;
  if (r.ok) h = await hold(page, 4);
  results.push({ kind: "warm", ...r, frames: h?.frames, stalls: h?.stalls });
  log(`warm ${i + 1}`, r.ok ? "映った" : "失敗", `${r.ms}ms`, r.detail, h ? `4 秒で ${h.frames} コマ・止まり ${h.stalls}` : "");
  await close(page);
  await page.waitForTimeout(1500);
}

log(`開け閉め（40 秒あけて。go2rtc が元を止めた後）: ${COLD} 回`);
for (let i = 0; i < COLD; i++) {
  await page.waitForTimeout(40_000);
  const r = await open(page);
  let h: { frames: number; stalls: number } | undefined;
  if (r.ok) h = await hold(page, 4);
  results.push({ kind: "cold", ...r, frames: h?.frames, stalls: h?.stalls });
  log(`cold ${i + 1}`, r.ok ? "映った" : "失敗", `${r.ms}ms`, r.detail, h ? `4 秒で ${h.frames} コマ・止まり ${h.stalls}` : "");
  await close(page);
}

log("3 つの画面で同時に");
const others = [await openPage(browser, 390, 844), await openPage(browser, 800, 1280)];
const together = await Promise.all([page, ...others].map((p) => open(p)));
log("同時", together.map((r) => `${r.ok ? "映った" : "失敗"} ${r.ms}ms ${r.ok ? "" : r.detail}`));
const togetherHold = await Promise.all([page, ...others].map((p) => hold(p, 10)));
log("同時 10 秒", togetherHold.map((h) => `${h.frames} コマ・止まり ${h.stalls}`));
for (const other of others) await close(other);

log(`長く映す: ${LONG_S} 秒（途中で首振り）`);
let stalls = 0;
let frames = 0;
let lastFreezes = 0;
for (let t = 0; t < LONG_S; t += 10) {
  if (t === 60 || t === 120) {
    for (const name of ["右へ向ける", "左へ向ける", "上へ向ける", "下へ向ける"]) {
      await page.getByRole("button", { name, exact: true }).click();
      await page.waitForTimeout(800);
    }
    log("首振りを 4 回押した");
  }
  const h = await hold(page, 10, 2);
  stalls += h.stalls;
  frames += h.frames;
  lastFreezes = h.last.freezes ?? lastFreezes;
  if (h.stalls > 0 || !h.last.live || t % 60 === 0)
    log(`long ${t + 10}s`, h.last.live ? "映っている" : `映っていない: ${h.last.status}`, `${h.frames} コマ`, `止まり ${h.stalls}`, `fps ${h.last.fps}`, `freeze ${h.last.freezes}/${h.last.freezeSec?.toFixed(1)}s`, `lost ${h.last.lost}`, h.last.size, h.last.route);
  if (!h.last.live) break;
}
log(`長く映す: 合わせて ${frames} コマ・止まり ${stalls}（2 秒ごとに見て、コマが増えなかった回）・freeze ${lastFreezes}`);
await close(page);

const ok = results.filter((r) => r.ok);
const ms = ok.map((r) => r.ms).sort((a, b) => a - b);
log("まとめ", {
  warm: `${results.filter((r) => r.kind === "warm" && r.ok).length}/${WARM}`,
  cold: `${results.filter((r) => r.kind === "cold" && r.ok).length}/${COLD}`,
  ms: { min: ms[0], median: ms[Math.floor(ms.length / 2)], max: ms.at(-1) },
  failures: results.filter((r) => !r.ok).map((r) => `${r.kind} ${r.detail}`),
});
await browser.close();
