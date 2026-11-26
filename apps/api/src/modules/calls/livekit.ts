// LiveKit とのやりとり（部屋の操作・参加用のトークン・webhook の確かめ）。
// 部屋の名前は通話の id、名乗り（identity）は参加者の id。
import {
  AccessToken,
  ParticipantInfo_State,
  RoomServiceClient,
  TwirpError,
  WebhookReceiver,
} from "livekit-server-sdk";
import { env } from "../../platform/env";

/**
 * 参加用のトークンが使える秒数。入る時と、つなぎ直す時にだけ確かめられる。
 * 入った後は LiveKit が 5 分ごとに新しいトークンを画面へ渡すので、それより長ければ足りる。
 */
export const MEDIA_TOKEN_TTL_SECONDS = 10 * 60;

/** LiveKit の返事を待つ秒数。 */
const REQUEST_TIMEOUT_SECONDS = 5;

export type LiveKitConfig = {
  /** api から見た LiveKit（例: http://livekit:7880）。 */
  url: string;
  apiKey: string;
  apiSecret: string;
};

/** webhook のうち、通話が使う所だけ。 */
export type MediaEvent = {
  event: string;
  roomName: string | null;
  identity: string | null;
};

export type LiveKit = ReturnType<typeof createLiveKit>;

export function createLiveKit(
  config: LiveKitConfig = {
    url: env.LIVEKIT_URL,
    apiKey: env.LIVEKIT_API_KEY,
    apiSecret: env.LIVEKIT_API_SECRET,
  },
) {
  const rooms = new RoomServiceClient(config.url, config.apiKey, config.apiSecret, {
    requestTimeout: REQUEST_TIMEOUT_SECONDS,
    failover: false,
  });
  const receiver = new WebhookReceiver(config.apiKey, config.apiSecret);

  return {
    /** 部屋を作る。`emptyTimeoutSeconds` は、誰も入らないまま部屋を残す長さ。 */
    async createRoom(callId: string, emptyTimeoutSeconds: number): Promise<void> {
      await rooms.createRoom({ name: callId, emptyTimeout: emptyTimeoutSeconds });
    },

    /** 部屋を消す（中にいる全員が切れる）。もう無い部屋なら、何もしない。 */
    async deleteRoom(callId: string): Promise<void> {
      await ignoreNotFound(rooms.deleteRoom(callId));
    },

    /** 1 人を部屋から出す。もういなければ、何もしない。 */
    async removeParticipant(callId: string, participantId: string): Promise<void> {
      await ignoreNotFound(rooms.removeParticipant(callId, participantId));
    },

    /** いま部屋にいる参加者の id。部屋が無ければ空。 */
    async presentParticipantIds(callId: string): Promise<Set<string>> {
      const participants = await rooms.listParticipants(callId);
      return new Set(
        participants
          .filter((p) => p.state !== ParticipantInfo_State.DISCONNECTED)
          .map((p) => p.identity),
      );
    },

    /** `callIds` のうち、LiveKit に部屋が残っているもの。 */
    async existingRooms(callIds: string[]): Promise<string[]> {
      if (callIds.length === 0) return [];
      const wanted = new Set(callIds);
      const found = await rooms.listRooms(callIds);
      return found.map((room) => room.name).filter((name) => wanted.has(name));
    },

    /** その通話の、その 1 人だけが入れるトークン。 */
    async token(input: {
      callId: string;
      participantId: string;
      name: string;
      canPublish: boolean;
    }): Promise<string> {
      const token = new AccessToken(config.apiKey, config.apiSecret, {
        identity: input.participantId,
        name: input.name,
        ttl: MEDIA_TOKEN_TTL_SECONDS,
      });
      token.addGrant({
        roomJoin: true,
        room: input.callId,
        canPublish: input.canPublish,
        canPublishData: input.canPublish,
        canSubscribe: true,
      });
      return await token.toJwt();
    },

    /**
     * webhook の署名（`Authorization` ヘッダの JWT と、本文の SHA-256）を確かめて読む。
     * 署名が無い・違う・本文が読めない時は null。
     */
    async readWebhook(body: string, authorization: string | undefined): Promise<MediaEvent | null> {
      try {
        const event = await receiver.receive(body, authorization);
        return {
          event: event.event,
          roomName: event.room?.name ?? null,
          identity: event.participant?.identity ?? null,
        };
      } catch {
        return null;
      }
    },
  };
}

async function ignoreNotFound(request: Promise<unknown>): Promise<void> {
  try {
    await request;
  } catch (error) {
    if (error instanceof TwirpError && error.code === "not_found") return;
    throw error;
  }
}
