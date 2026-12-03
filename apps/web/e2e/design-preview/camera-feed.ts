/**
 * 作りもののカメラの映像（見た目を確かめる道具 shoot.ts のため）。
 *
 * 画面の `POST /api/cameras/:id/webrtc`（offer を送り、answer の流れを受ける）を、ページの中で横取りする。
 * 答えるのは、同じページの中に立てた「作りもののカメラ」（RTCPeerConnection。その場で描いた部屋の絵を送る）。
 * 画面の側（src/cameras/webrtc.ts）は、本物の Home Assistant とつなぐ時と同じ道を通って、映像を受ける。
 * `page.addInitScript(fakeCameraFeed)` で入れる。ページの中で動くので、この関数の外の物は使わない。
 */
export function fakeCameraFeed(): void {
  const realFetch = window.fetch.bind(window);
  const WEBRTC = /\/api\/cameras\/[^/]+\/webrtc$/;

  /** 見守りカメラが、部屋を斜め上から映したような絵。右下の時刻が進み、床のボールが転がる。 */
  const paint = (): MediaStream => {
    const W = 1280;
    const H = 720;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const draw = () => {
      if (!ctx) return;
      const t = performance.now();
      // 壁と床
      const wall = ctx.createLinearGradient(0, 0, 0, H);
      wall.addColorStop(0, "#e9dcc6");
      wall.addColorStop(1, "#cbb89a");
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#9c7a54";
      ctx.beginPath();
      ctx.moveTo(0, 470);
      ctx.lineTo(W, 430);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.fill();
      // 窓（外は明るい空）
      const sky = ctx.createLinearGradient(0, 90, 0, 360);
      sky.addColorStop(0, "#9fd0f2");
      sky.addColorStop(1, "#e3f2fb");
      ctx.fillStyle = "#f6f1e7";
      ctx.fillRect(110, 80, 330, 290);
      ctx.fillStyle = sky;
      ctx.fillRect(126, 96, 298, 258);
      ctx.fillStyle = "#f6f1e7";
      ctx.fillRect(268, 96, 14, 258);
      // ソファ
      ctx.fillStyle = "#3d5a80";
      ctx.beginPath();
      ctx.roundRect(640, 300, 480, 150, 28);
      ctx.fill();
      ctx.fillStyle = "#33507a";
      ctx.beginPath();
      ctx.roundRect(610, 400, 540, 120, 30);
      ctx.fill();
      // 鉢植え
      ctx.fillStyle = "#b5653f";
      ctx.fillRect(500, 420, 70, 80);
      ctx.fillStyle = "#4f8a4b";
      for (const [x, y, r] of [
        [535, 380, 46],
        [505, 345, 34],
        [565, 340, 36],
        [535, 305, 30],
      ] as const) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 床のボール（ゆっくり行き来する）
      const x = 360 + Math.sin(t / 1800) * 220;
      ctx.fillStyle = "#e4572e";
      ctx.beginPath();
      ctx.arc(x, 610, 34, 0, Math.PI * 2);
      ctx.fill();
      // 見守りカメラらしい、右下の時刻
      const stamp = new Date().toLocaleString("ja-JP", { hour12: false });
      ctx.font = "bold 30px monospace";
      const width = ctx.measureText(stamp).width;
      ctx.fillStyle = "rgb(0 0 0 / 0.45)";
      ctx.fillRect(W - width - 52, H - 70, width + 32, 46);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(stamp, W - width - 36, H - 36);
    };
    draw();
    window.setInterval(draw, 200);
    return canvas.captureStream(5);
  };

  /** 自分の ICE の候補を集め終わるまで（か、2 秒まで）待つ。 */
  const gathered = (peer: RTCPeerConnection) =>
    new Promise<void>((resolve) => {
      if (peer.iceGatheringState === "complete") return resolve();
      peer.addEventListener("icegatheringstatechange", () => {
        if (peer.iceGatheringState === "complete") resolve();
      });
      window.setTimeout(resolve, 2_000);
    });

  const fetchWithCamera = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input);
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    if (method.toUpperCase() !== "POST" || !WEBRTC.test(new URL(url, location.href).pathname)) {
      return realFetch(input, init);
    }
    const { offer } = JSON.parse(String(init?.body)) as { offer: string };
    const camera = new RTCPeerConnection({ iceServers: [] });
    await camera.setRemoteDescription({ type: "offer", sdp: offer });
    // offer の「受けるだけ」の映像に、絵を載せる（setRemoteDescription の後の addTrack は、その枠を使う）
    const stream = paint();
    for (const track of stream.getVideoTracks()) {
      // WebRTC は、つないだ直後は送る量を絞り、絵を小さくして送る。写真がぼやけないよう、細かさを保たせる
      track.contentHint = "detail";
      camera.addTrack(track, stream);
    }
    // 音も載せる（offer が尋ねていれば。中身は無音。カメラの面に「音を出す」が出る）
    if (/^m=audio /m.test(offer)) {
      const audio = new AudioContext();
      const sink = audio.createMediaStreamDestination();
      for (const track of sink.stream.getAudioTracks()) camera.addTrack(track, stream);
      camera.addEventListener("connectionstatechange", () => {
        if (camera.connectionState === "closed") void audio.close();
      });
    }
    await camera.setLocalDescription(await camera.createAnswer());
    await gathered(camera);
    const line = `${JSON.stringify({ type: "answer", answer: camera.localDescription?.sdp })}\n`;
    init?.signal?.addEventListener("abort", () => camera.close());
    // 流れは閉じない（閉じると、画面は「映像が止まった」と受け取る）
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => controller.enqueue(new TextEncoder().encode(line)),
      cancel: () => camera.close(),
    });
    return new Response(body, { headers: { "content-type": "application/x-ndjson" } });
  };
  // 型は Bun の fetch（`preconnect` を持つ）になっているが、ページの中の fetch は、ブラウザの物
  window.fetch = fetchWithCamera as typeof window.fetch;
}
