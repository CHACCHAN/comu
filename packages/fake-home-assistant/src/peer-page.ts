// 作り物の HA の「映す側のページ」（/peer）。e2e で、本物の映像を流すために、ブラウザで開いておく。
// 作り物の HA（/peer/ws）から offer を受け、動く絵（canvas）と、小さな音を WebRTC で送る（go2rtc の代わり）。
// answer はすぐに返し、候補は、見つかるたびに後から送る（本物の HA と同じ）。
// 見て確かめられるように、`window.fakeCamera`（つないでいる数など）と、画面の字に様子を出す。
export const PEER_PAGE = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>作り物のカメラ</title>
<style>
  body { margin: 0; padding: 16px; font: 16px/1.5 system-ui, sans-serif; background: #f5f5f5; color: #222; }
  canvas { display: block; width: 320px; height: 180px; border-radius: 8px; background: #000; }
  #status { margin-top: 8px; }
</style>
</head>
<body>
<canvas id="camera" width="320" height="180"></canvas>
<p id="status" role="status">つないでいない</p>
<script>
(() => {
  const canvas = document.getElementById("camera");
  const status = document.getElementById("status");
  const context = canvas.getContext("2d");
  let tick = 0;
  // 絵が毎回変わるように: ゆっくり色の変わる地に、横へ動く棒と、時刻
  function draw() {
    tick += 1;
    context.fillStyle = "hsl(" + ((tick * 3) % 360) + " 55% 35%)";
    context.fillRect(0, 0, 320, 180);
    context.fillStyle = "#ffffff";
    context.fillRect((tick * 6) % 320, 0, 28, 180);
    context.fillStyle = "#ffe14d";
    context.fillRect(0, 150 - ((tick * 2) % 120), 320, 12);
    context.fillStyle = "#000000";
    context.font = "bold 20px monospace";
    context.fillText(new Date().toISOString().slice(11, 23), 12, 30);
  }
  draw();
  // 後ろに回っても絵を描き続けるように、requestAnimationFrame でなく、時計で描く
  setInterval(draw, 66);
  const track = canvas.captureStream(15).getVideoTracks()[0];
  // 音（本物のカメラのマイクの代わり。小さな音を鳴らし続ける）。offer が音を尋ねた時だけ載せる
  const audio = new AudioContext();
  const tone = audio.createOscillator();
  const level = audio.createGain();
  level.gain.value = 0.05;
  const sink = audio.createMediaStreamDestination();
  tone.connect(level).connect(sink);
  tone.start();
  const sound = sink.stream.getAudioTracks()[0];

  const sessions = new Map();
  // audio: 音を尋ねる offer に、音を載せて答えた事があるか
  const state = { connected: false, sessions: 0, total: 0, connectedSessions: 0, audio: false };
  window.fakeCamera = state;

  function render() {
    state.sessions = sessions.size;
    state.connectedSessions = [...sessions.values()].filter(
      (entry) => entry.pc.connectionState === "connected",
    ).length;
    status.textContent =
      (state.connected ? "作り物の HA につないでいる" : "つないでいない") +
      "・つなぎ " + state.sessions + "（映している " + state.connectedSessions + "）" +
      "・これまで " + state.total;
  }

  let socket = null;
  function send(message) {
    if (socket !== null && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }

  async function offer(sessionId, sdp) {
    const pc = new RTCPeerConnection({ iceServers: [] });
    let remoteSet;
    const entry = { pc, ready: new Promise((resolve) => { remoteSet = resolve; }) };
    sessions.set(sessionId, entry);
    state.total += 1;
    render();
    pc.onicecandidate = (event) => {
      if (event.candidate) send({ type: "candidate", sessionId, candidate: event.candidate.toJSON() });
    };
    pc.onconnectionstatechange = render;
    try {
      await pc.setRemoteDescription({ type: "offer", sdp });
      remoteSet();
      const video = pc.getTransceivers().find((t) => t.receiver.track.kind === "video");
      if (video) {
        video.direction = "sendonly";
        await video.sender.replaceTrack(track);
      } else {
        pc.addTrack(track, new MediaStream([track]));
      }
      const hearing = pc.getTransceivers().find((t) => t.receiver.track.kind === "audio");
      if (hearing) {
        hearing.direction = "sendonly";
        await hearing.sender.replaceTrack(sound);
        state.audio = true;
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      send({ type: "answer", sessionId, sdp: pc.localDescription.sdp });
    } catch (error) {
      console.error("作り物のカメラ: answer を作れない", error);
      close(sessionId);
    }
  }

  async function candidate(sessionId, init) {
    const entry = sessions.get(sessionId);
    if (!entry) return;
    await entry.ready;
    try {
      await entry.pc.addIceCandidate(init);
    } catch (error) {
      console.warn("作り物のカメラ: 候補を足せない", error);
    }
  }

  function close(sessionId) {
    const entry = sessions.get(sessionId);
    if (!entry) return;
    sessions.delete(sessionId);
    entry.pc.close();
    render();
  }

  function connect() {
    const scheme = location.protocol === "https:" ? "wss://" : "ws://";
    socket = new WebSocket(scheme + location.host + "/peer/ws");
    socket.onopen = () => {
      state.connected = true;
      render();
    };
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === "offer") offer(message.sessionId, message.sdp);
      else if (message.type === "candidate") candidate(message.sessionId, message.candidate);
      else if (message.type === "close") close(message.sessionId);
    };
    socket.onclose = () => {
      state.connected = false;
      for (const sessionId of [...sessions.keys()]) close(sessionId);
      render();
      setTimeout(connect, 1000);
    };
  }
  connect();
  render();
})();
</script>
</body>
</html>
`;
