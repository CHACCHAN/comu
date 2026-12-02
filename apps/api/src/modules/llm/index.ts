// llm: api と、言葉のモデル（LLM）のつながり。窓口は LiteLLM（OpenAI と同じ形の API）。持つテーブルは無い。
// LLM に触るのは、このモジュールだけ。鍵は api だけが持ち、画面には渡さない。
// いまある働きは、部屋の絵の候補を作る事（`POST /api/llm/room-pictures`）と、ホームの配置の案を作る事（`POST /api/llm/home-layouts`）。
export { createLlm, type LlmOptions } from "./routes";
