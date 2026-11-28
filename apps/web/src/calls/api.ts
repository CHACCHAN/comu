// 通話の api（/api/calls）の呼び出し口。返事は、共有のスキーマで確かめる。
import {
  type Call,
  callResponseSchema,
  currentCallResponseSchema,
  type JoinCallResponse,
  joinCallResponseSchema,
  type StartCallRequest,
} from "@comu/shared";
import { api, call } from "../api";

export type CallsApi = {
  /** かける。 */
  start: (request: StartCallRequest) => Promise<JoinCallResponse>;
  /** 出る。 */
  answer: (callId: string) => Promise<JoinCallResponse>;
  /** 家の中で続いている通話に、途中から入る。 */
  join: (callId: string) => Promise<JoinCallResponse>;
  /** 出ない。 */
  decline: (callId: string) => Promise<Call>;
  /** 切る・呼び出しをやめる。何度呼んでもよい。 */
  leave: (callId: string) => Promise<Call>;
  /** ページを閉じる時に切る。返事は待てないので、送るだけ（ブラウザが、閉じたあとも届ける）。 */
  leaveOnExit: (callId: string) => void;
  /** 自分が呼び出されている・入っている通話（無ければ null）。 */
  current: () => Promise<Call | null>;
};

const one = api.calls[":id"];

export const callsApi: CallsApi = {
  start: (json) => call(api.calls.$post({ json }), joinCallResponseSchema),
  answer: (id) => call(one.answer.$post({ param: { id } }), joinCallResponseSchema),
  join: (id) => call(one.join.$post({ param: { id } }), joinCallResponseSchema),
  decline: async (id) =>
    (await call(one.decline.$post({ param: { id } }), callResponseSchema)).call,
  leave: async (id) => (await call(one.leave.$post({ param: { id } }), callResponseSchema)).call,
  leaveOnExit: (id) => {
    void one.leave.$post({ param: { id } }, { init: { keepalive: true } }).catch(() => {});
  },
  current: async () => (await call(api.calls.current.$get(), currentCallResponseSchema)).call,
};
