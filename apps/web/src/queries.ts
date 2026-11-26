import {
  type ApprovePairingRequest,
  approvePairingResponseSchema,
  type ClaimPairingResponse,
  claimPairingResponseSchema,
  type Device,
  deviceListResponseSchema,
  deviceResponseSchema,
  meResponseSchema,
  type Principal,
  type Room,
  realtimeTicketResponseSchema,
  roomListResponseSchema,
  roomResponseSchema,
  type Sound,
  type SoundSlot,
  type StartPairingResponse,
  soundListResponseSchema,
  soundResponseSchema,
  startPairingResponseSchema,
  type UpdateDeviceRequest,
} from "@comu/shared";
import {
  MutationCache,
  QueryCache,
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, call, download, isApiError } from "./api";
import { clearDeviceToken, getDeviceToken, setDeviceToken } from "./device-token";

const ROOM_IMAGE = "room-image";

const keys = {
  me: ["me"],
  rooms: ["rooms"],
  devices: ["devices"],
  roomImage: (roomId: string, version: string) => [ROOM_IMAGE, roomId, version],
  sounds: ["sounds"],
  pairing: ["pairing"],
  claim: (pairingSecret: string) => ["pairing", "claim", pairingSecret],
} as const;

export function createQueryClient(): QueryClient {
  // ログインが切れた・端末が削除された時は、どの呼び出しで気づいても、送り主を確かめ直す
  const onError = (error: unknown) => {
    if (isApiError(error, "unauthenticated")) client.invalidateQueries({ queryKey: keys.me });
  };
  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        // api が断った時（4xx）は、繰り返しても同じ。届かなかった時だけやり直す
        retry: (count, error) => isApiError(error, "network") && count < 2,
      },
    },
  });
  // 部屋の画像は、画面の中の URL（blob:）にして持つ。使わなくなって捨てる時に、URL も手放す
  client.getQueryCache().subscribe((event) => {
    const { queryKey, state } = event.query;
    if (event.type === "removed" && queryKey[0] === ROOM_IMAGE && typeof state.data === "string") {
      URL.revokeObjectURL(state.data);
    }
  });
  return client;
}

// --- 送り主 ---

const ME_RETRY_MS = 5_000;

async function fetchMe(): Promise<Principal | null> {
  const tokenAtStart = getDeviceToken();
  const { principal } = await call(api.me.$get(), meResponseSchema);
  // トークンを持っているのに誰でもない時は、管理者に端末を削除されている。使えないトークンは捨てる。
  // （待っている間に新しく登録し直したトークンは、消さない）
  if (principal === null && tokenAtStart !== null && getDeviceToken() === tokenAtStart) {
    clearDeviceToken();
  }
  return principal;
}

/** いまの送り主（利用者・端末・どちらでもない）。 */
export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: fetchMe,
    // 壁のタブレットは、誰も触らなくても、サーバーが戻ったら自分で立ち直る
    refetchInterval: (query) => (query.state.status === "error" ? ME_RETRY_MS : false),
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => call(api.auth.logout.$post()),
    onSuccess: () => {
      client.setQueryData<Principal | null>(keys.me, null);
      client.removeQueries({ queryKey: keys.rooms });
      client.removeQueries({ queryKey: keys.devices });
    },
  });
}

// --- 部屋と端末 ---

/** 壁のタブレットは開きっぱなしなので、一覧はときどき取り直す。 */
const LIST_REFRESH_MS = 60_000;

export function useRooms() {
  return useQuery({
    queryKey: keys.rooms,
    queryFn: async () => (await call(api.rooms.$get(), roomListResponseSchema)).rooms,
    refetchInterval: LIST_REFRESH_MS,
  });
}

export function useDevices() {
  return useQuery({
    queryKey: keys.devices,
    queryFn: async () => (await call(api.devices.$get(), deviceListResponseSchema)).devices,
    refetchInterval: LIST_REFRESH_MS,
  });
}

/** 部屋を作る（`id` なし）か、名前を変える（`id` あり）。 */
export function useSaveRoom() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }: { id?: string; name: string }): Promise<Room> => {
      const request =
        id === undefined
          ? api.rooms.$post({ json: { name } })
          : api.rooms[":id"].$patch({ param: { id }, json: { name } });
      return (await call(request, roomResponseSchema)).room;
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.rooms }),
  });
}

/** 部屋の画像を入れる・入れ替える（`image` あり）か、外す（`image` が null）。 */
export function useSaveRoomImage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, image }: { id: string; image: Blob | null }): Promise<void> => {
      if (image === null) {
        await call(api.rooms[":id"].image.$delete({ param: { id } }));
        return;
      }
      // 本文は、画像そのもの（形式は、ブラウザが Blob から付ける）
      const request = api.rooms[":id"].image.$put({ param: { id } }, { init: { body: image } });
      const { room } = await call(request, roomResponseSchema);
      // 送ったばかりの物を、取り直さない
      if (room.imageVersion !== null) {
        client.setQueryData(keys.roomImage(id, room.imageVersion), URL.createObjectURL(image));
      }
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.rooms }),
  });
}

/**
 * 部屋の画像（管理者が入れた物）を、`<img>` に渡せる URL で返す。
 * 画像の無い部屋と、まだ読めていない間は undefined（その間は、名前から選んだ絵を出す）。
 * `<img src>` に api の URL を直接は書かない: タブレットのアプリは、端末トークンのヘッダを付けないと取れない。
 */
export function useRoomImage(
  room: Pick<Room, "id" | "imageVersion"> | null | undefined,
): string | undefined {
  const id = room?.id ?? null;
  const version = room?.imageVersion ?? null;
  const { data } = useQuery({
    queryKey: keys.roomImage(id ?? "", version ?? ""),
    enabled: id !== null && version !== null,
    queryFn: async () => {
      const request = api.rooms[":id"].image.$get({
        param: { id: id ?? "" },
        query: { v: version ?? undefined },
      });
      return URL.createObjectURL(await download(request));
    },
    // 版が同じなら、中身も同じ
    staleTime: Number.POSITIVE_INFINITY,
    // 入れ替えた時は、新しい物が読めるまで、前の画像を出しておく（絵に戻って、ちらつかないように）
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === id ? previous : undefined,
  });
  return version === null ? undefined : data;
}

/** 部屋の id だけが分かっている所（通話の相手）で、その部屋の画像を返す。 */
export function useRoomImageOf(roomId: string | null | undefined): string | undefined {
  const rooms = useRooms().data;
  return useRoomImage(roomId ? rooms?.find((room) => room.id === roomId) : undefined);
}

// --- 家の音 ---

/** 管理者が音を入れた所の一覧（無い所は、初めからの音）。送り主がいる間だけ取る。 */
export function useSounds(enabled = true) {
  return useQuery({
    queryKey: keys.sounds,
    queryFn: async () => (await call(api.sounds.$get(), soundListResponseSchema)).sounds,
    enabled,
    refetchInterval: LIST_REFRESH_MS,
  });
}

/** 管理者が入れた音の中身を取る。 */
export async function fetchSoundFile(sound: Sound): Promise<ArrayBuffer> {
  const request = api.sounds[":slot"].file.$get({
    param: { slot: sound.slot },
    query: { v: sound.version },
  });
  return (await download(request)).arrayBuffer();
}

/** 音を入れる・入れ替える（`file` あり）か、初めからの音に戻す（`file` が null）。入れた時は、その音を返す。 */
export function useSaveSound() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      slot,
      file,
    }: {
      slot: SoundSlot;
      file: Blob | null;
    }): Promise<Sound | null> => {
      if (file === null) {
        await call(api.sounds[":slot"].$delete({ param: { slot } }));
        return null;
      }
      // 本文は、音そのもの
      const request = api.sounds[":slot"].$put({ param: { slot } }, { init: { body: file } });
      return (await call(request, soundResponseSchema)).sound;
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.sounds }),
  });
}

/** 合図で「家の音が変わった」と知った時に、取り直す。 */
export function refreshSounds(client: QueryClient): void {
  client.invalidateQueries({ queryKey: keys.sounds });
}

export function useDeleteRoom() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(api.rooms[":id"].$delete({ param: { id } })),
    onSettled: () => {
      client.invalidateQueries({ queryKey: keys.rooms });
      client.invalidateQueries({ queryKey: keys.devices });
    },
  });
}

export function useUpdateDevice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...json }: UpdateDeviceRequest & { id: string }): Promise<Device> =>
      (await call(api.devices[":id"].$patch({ param: { id }, json }), deviceResponseSchema)).device,
    onSettled: () => {
      client.invalidateQueries({ queryKey: keys.devices });
      client.invalidateQueries({ queryKey: keys.rooms });
    },
  });
}

export function useDeleteDevice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(api.devices[":id"].$delete({ param: { id } })),
    onSettled: () => client.invalidateQueries({ queryKey: keys.devices }),
  });
}

// --- 合図（realtime） ---

/** 合図（WebSocket）の切符をもらう。送り主がいない（ログインが切れた・端末が削除された）なら null。 */
export async function fetchRealtimeTicket(): Promise<string | null> {
  try {
    return (await call(api.realtime.ticket.$post(), realtimeTicketResponseSchema)).ticket;
  } catch (error) {
    if (isApiError(error, "unauthenticated")) return null;
    throw error;
  }
}

/** 送り主を確かめ直す。端末が削除されていれば、`fetchMe` がトークンを捨て、入口の画面に戻る。 */
export function recheckMe(client: QueryClient): Promise<void> {
  return client.invalidateQueries({ queryKey: keys.me });
}

/**
 * 合図で「一覧が変わった」と知った時に、取り直す。
 * 部屋と端末は互いに関わるので（端末は部屋に属する）、上の操作と同じく、両方を取り直す。
 * タブレットは、自分の名前と部屋（送り主）も変わっているかもしれない。
 */
export function refreshLists(client: QueryClient, principal: Principal["kind"]): void {
  client.invalidateQueries({ queryKey: keys.rooms });
  client.invalidateQueries({ queryKey: keys.devices });
  if (principal === "device") client.invalidateQueries({ queryKey: keys.me });
}

/** 端末の接続が切れた時に、「最後につながった時」を取り直す。 */
export function refreshDevices(client: QueryClient): void {
  client.invalidateQueries({ queryKey: keys.devices });
}

// --- 端末の登録（ペアリング） ---

/** 管理者が、タブレットに出ている番号を入れて登録する。 */
export function useApprovePairing() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (json: ApprovePairingRequest): Promise<Device> =>
      (await call(api.pairing.approve.$post({ json }), approvePairingResponseSchema)).device,
    onSettled: () => {
      client.invalidateQueries({ queryKey: keys.devices });
      client.invalidateQueries({ queryKey: keys.rooms });
    },
  });
}

export type Pairing = StartPairingResponse & {
  /** 番号を受け取った時の、この端末の時計。残り時間はここから数える。 */
  receivedAt: number;
};

/**
 * タブレットが、登録用の番号をもらう。登録の画面を開くたびに新しい番号になる（使い終わった番号を残さない）。
 * 期限が切れて取り直す時は `refetch` を呼ぶ。
 */
export function usePairing(enabled: boolean) {
  return useQuery({
    queryKey: keys.pairing,
    queryFn: async (): Promise<Pairing> => ({
      ...(await call(api.pairing.$post(), startPairingResponseSchema)),
      receivedAt: Date.now(),
    }),
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

const CLAIM_INTERVAL_MS = 2_000;

/**
 * タブレットが、管理者に登録されたかを 2 秒ごとに尋ねる。
 * 端末トークンは 1 度しか返らないので、受け取ったその場で保存する。
 */
export function useClaimPairing(pairingSecret: string | undefined) {
  const client = useQueryClient();
  return useQuery({
    queryKey: keys.claim(pairingSecret ?? ""),
    queryFn: async (): Promise<ClaimPairingResponse> => {
      const result = await call(
        api.pairing.claim.$post({ json: { pairingSecret: pairingSecret ?? "" } }),
        claimPairingResponseSchema,
      );
      if (result.status === "approved") {
        setDeviceToken(result.deviceToken);
        await client.invalidateQueries({ queryKey: keys.me });
      }
      return result;
    },
    enabled: pairingSecret !== undefined,
    // 番号が無くなった（404）ら止める。届かないだけなら、尋ね続ける
    refetchInterval: (query) =>
      query.state.data?.status === "approved" || isApiError(query.state.error, "pairing_not_found")
        ? false
        : CLAIM_INTERVAL_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}
