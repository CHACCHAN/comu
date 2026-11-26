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
  roomListResponseSchema,
  roomResponseSchema,
  type StartPairingResponse,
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
import { api, call, isApiError } from "./api";
import { clearDeviceToken, getDeviceToken, setDeviceToken } from "./device-token";

const keys = {
  me: ["me"],
  rooms: ["rooms"],
  devices: ["devices"],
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
