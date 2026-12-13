import {
  type ApprovePairingRequest,
  approvePairingResponseSchema,
  type Camera,
  type CameraPanTiltMove,
  type Car,
  type CarCheck,
  type CarLabel,
  type CarReference,
  type CarWatch,
  type ClaimPairingResponse,
  type CreateCameraRequest,
  type CreateSwitchRequest,
  cameraListResponseSchema,
  cameraResponseSchema,
  cameraSourcesResponseSchema,
  carCheckResponseSchema,
  carReferenceResponseSchema,
  carResponseSchema,
  carWatchResponseSchema,
  claimPairingResponseSchema,
  type Device,
  deviceListResponseSchema,
  deviceResponseSchema,
  type Home,
  type HomeLayout,
  type HomeLayoutProposalsRequest,
  homeLayoutProposalsResponseSchema,
  homeResponseSchema,
  listPeopleResponseSchema,
  llmStatusResponseSchema,
  type MissedCall,
  meResponseSchema,
  missedCallsResponseSchema,
  newsResponseSchema,
  newsSourcesResponseSchema,
  ongoingCallsResponseSchema,
  type Principal,
  playSoundEffectResponseSchema,
  quakeSourceResponseSchema,
  type Room,
  type RoomPicture,
  type RoomPicturesRequest,
  realtimeTicketResponseSchema,
  roomListResponseSchema,
  roomPicturesResponseSchema,
  roomResponseSchema,
  type Sound,
  type SoundEffect,
  type SoundSlot,
  type StartPairingResponse,
  type Switch,
  soundEffectListResponseSchema,
  soundEffectResponseSchema,
  soundListResponseSchema,
  soundResponseSchema,
  startPairingResponseSchema,
  switchListResponseSchema,
  switchResponseSchema,
  switchSourcesResponseSchema,
  type UpdateCameraRequest,
  type UpdateCarWatchRequest,
  type UpdateDeviceRequest,
  type UpdateHomeSettingsRequest,
  type UpdateSwitchRequest,
  weatherResponseSchema,
  weatherSourcesResponseSchema,
} from "@comu/shared";
import {
  MutationCache,
  QueryCache,
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, call, download, isApiError, openStream } from "./api";
import { clearDeviceToken, getDeviceToken, setDeviceToken } from "./device-token";

const ROOM_IMAGE = "room-image";
const HOME_PHOTO = "home-photo";

const keys = {
  me: ["me"],
  rooms: ["rooms"],
  devices: ["devices"],
  cameras: ["cameras"],
  /** 先が `cameras` と同じなので、`cameras` を取り直すと、これも取り直す */
  cameraSources: ["cameras", "sources"],
  switches: ["switches"],
  /** 先が `switches` と同じなので、`switches` を取り直すと、これも取り直す */
  switchSources: ["switches", "sources"],
  /** 車が家にあるか。`car` の合図で、`["car", …]` の全部を取り直す */
  car: ["car"],
  carWatch: ["car", "watch"],
  people: ["people"],
  ongoingCalls: ["ongoing-calls"],
  missedCalls: ["missed-calls"],
  roomImage: (roomId: string, version: string) => [ROOM_IMAGE, roomId, version],
  sounds: ["sounds"],
  soundEffects: ["sound-effects"],
  home: ["home"],
  llm: ["llm"],
  weather: ["home-weather"],
  weatherSources: ["home-weather-sources"],
  newsSources: ["home-news-sources"],
  news: ["home-news"],
  quakeSource: ["home-quake"],
  homePhoto: (photoId: string) => [HOME_PHOTO, photoId],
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
  // 部屋の画像と、写真立ての写真は、画面の中の URL（blob:）にして持つ。使わなくなって捨てる時に、URL も手放す
  client.getQueryCache().subscribe((event) => {
    const { queryKey, state } = event.query;
    const held = queryKey[0] === ROOM_IMAGE || queryKey[0] === HOME_PHOTO;
    if (event.type === "removed" && held && typeof state.data === "string") {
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
      client.removeQueries({ queryKey: keys.people });
      client.removeQueries({ queryKey: keys.ongoingCalls });
      client.removeQueries({ queryKey: keys.missedCalls });
      client.removeQueries({ queryKey: keys.home });
      client.removeQueries({ queryKey: keys.weather });
      client.removeQueries({ queryKey: keys.weatherSources });
      client.removeQueries({ queryKey: keys.news });
      client.removeQueries({ queryKey: keys.newsSources });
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

/**
 * 部屋に置いたカメラ（作った順。Home Assistant のカメラ）。古い api には無いので、その時は、空のまま（画面は `?? []`）。
 * HA のつながりが変わると、`cameras` の合図で取り直す（`available` が変わる）。
 */
export function useCameras() {
  return useQuery({
    queryKey: keys.cameras,
    queryFn: async () => (await call(api.cameras.$get(), cameraListResponseSchema)).cameras,
    refetchInterval: LIST_REFRESH_MS,
    retry: false,
  });
}

/** カメラの首振り。1 回で、その向きへ 1 歩動く。`home` は、元の向き（真ん中）へ戻す（動き終わるのは待たない）。 */
export function usePanTiltCamera() {
  return useMutation({
    mutationFn: ({ cameraId, direction }: { cameraId: string; direction: CameraPanTiltMove }) =>
      call(api.cameras[":id"]["pan-tilt"].$post({ param: { id: cameraId }, json: { direction } })),
  });
}

/**
 * Home Assistant にあるカメラと、api と HA のつながり（管理者だけ）。部屋に置くカメラを選ぶ所で使う。
 * 開いている間は、HA で足したカメラが出るように、少しずつ取り直す。
 */
export function useCameraSources(enabled = true) {
  return useQuery({
    queryKey: keys.cameraSources,
    queryFn: () => call(api.cameras.sources.$get(), cameraSourcesResponseSchema),
    enabled,
    refetchInterval: 10_000,
    retry: false,
  });
}

/** カメラを部屋に置く（管理者）。api は、HA にそのカメラがあるかを確かめる。 */
export function useAddCamera() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (json: CreateCameraRequest): Promise<Camera> =>
      (await call(api.cameras.$post({ json }), cameraResponseSchema)).camera,
    onSettled: () => client.invalidateQueries({ queryKey: keys.cameras }),
  });
}

/** カメラの名前・部屋・HA のカメラを変える（管理者）。 */
export function useUpdateCamera() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...json }: UpdateCameraRequest & { id: string }): Promise<Camera> =>
      (await call(api.cameras[":id"].$patch({ param: { id }, json }), cameraResponseSchema)).camera,
    onSettled: () => client.invalidateQueries({ queryKey: keys.cameras }),
  });
}

export function useDeleteCamera() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(api.cameras[":id"].$delete({ param: { id } })),
    onSettled: () => client.invalidateQueries({ queryKey: keys.cameras }),
  });
}

/**
 * 車が家にあるか（見られる人と端末の全部）。api が、管理者の選んだカメラの絵を見本と比べて決める。
 * 様子が変わった時は、`car` の合図で取り直す。`enabled` が false なら、画面は、この働きを出さない。
 */
export function useCar(enabled = true) {
  return useQuery({
    queryKey: keys.car,
    queryFn: async (): Promise<Car> => (await call(api.car.$get(), carResponseSchema)).car,
    refetchInterval: LIST_REFRESH_MS,
    retry: false,
    enabled,
  });
}

/** 車の見張りの設定（見るカメラ・範囲・見本・最後に確かめた結果。管理者だけ）。 */
export function useCarWatch(enabled = true) {
  return useQuery({
    queryKey: keys.carWatch,
    queryFn: async (): Promise<CarWatch> =>
      (await call(api.car.watch.$get(), carWatchResponseSchema)).watch,
    retry: false,
    enabled,
  });
}

/** 見るカメラと範囲を変える（管理者）。変えると、見本は全部消える。 */
export function useUpdateCarWatch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (json: UpdateCarWatchRequest): Promise<CarWatch> =>
      (await call(api.car.watch.$put({ json }), carWatchResponseSchema)).watch,
    onSettled: () => client.invalidateQueries({ queryKey: keys.car }),
  });
}

/** いまのカメラの絵を、見本として覚える（管理者）。絵を撮って特徴を取るので、少しかかる。 */
export function useAddCarReference() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (label: CarLabel): Promise<CarReference> =>
      (await call(api.car.references.$post({ json: { label } }), carReferenceResponseSchema))
        .reference,
    onSettled: () => client.invalidateQueries({ queryKey: keys.car }),
  });
}

/** 見本を 1 枚、外す（管理者）。 */
export function useDeleteCarReference() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(api.car.references[":id"].$delete({ param: { id } })),
    onSettled: () => client.invalidateQueries({ queryKey: keys.car }),
  });
}

/** いまの絵で、確かめる（管理者）。その 1 枚の答えと、見本との近さが返る。 */
export function useCheckCar() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<CarCheck> =>
      (await call(api.car.check.$post(), carCheckResponseSchema)).check,
    onSettled: () => client.invalidateQueries({ queryKey: keys.car }),
  });
}

/** 車を見るカメラの、いまの 1 枚（管理者）。`<img>` に渡す道。`stamp` を変えると、撮り直す。 */
export function carSnapshotUrl(cameraId: string, stamp: number): string {
  return `/api/car/snapshot?cameraId=${encodeURIComponent(cameraId)}&t=${stamp}`;
}

/** 見本の小さな絵（管理者）。`<img>` に渡す道。 */
export function carReferencePictureUrl(referenceId: string): string {
  return `/api/car/references/${encodeURIComponent(referenceId)}/picture`;
}

/**
 * 部屋に置いた照明とスイッチ（作った順。Home Assistant の `light.*`・`switch.*`）。
 * 点いた・消えた・HA のつながりが変わった時は、`switches` の合図で取り直す（`on`・`available` が変わる）。
 */
export function useSwitches() {
  return useQuery({
    queryKey: keys.switches,
    queryFn: async () => (await call(api.switches.$get(), switchListResponseSchema)).switches,
    refetchInterval: LIST_REFRESH_MS,
    retry: false,
  });
}

/**
 * 照明・スイッチを、点ける・消す（入れる・切る）。部屋を見られる人と端末の全部ができる。
 * 先回りして様子を変えない（押したボタンが、返事を待つ形になる）。返事のいまの様子で一覧を直し、合図の取り直しが追いかける。
 */
export function useTurnSwitch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }): Promise<Switch> =>
      (
        await call(
          api.switches[":id"].state.$post({ param: { id }, json: { on } }),
          switchResponseSchema,
        )
      ).switch,
    onSuccess: (updated) =>
      client.setQueryData<Switch[]>(keys.switches, (list) =>
        list?.map((each) => (each.id === updated.id ? updated : each)),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: keys.switches, exact: true }),
  });
}

/**
 * Home Assistant にある照明とスイッチと、api と HA のつながり（管理者だけ）。部屋に置く物を選ぶ所で使う。
 * 開いている間は、HA で足した物が出るように、少しずつ取り直す。
 */
export function useSwitchSources(enabled = true) {
  return useQuery({
    queryKey: keys.switchSources,
    queryFn: () => call(api.switches.sources.$get(), switchSourcesResponseSchema),
    enabled,
    refetchInterval: 10_000,
    retry: false,
  });
}

/** 照明・スイッチを部屋に置く（管理者）。api は、HA にその物があるかを確かめる。 */
export function useAddSwitch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (json: CreateSwitchRequest): Promise<Switch> =>
      (await call(api.switches.$post({ json }), switchResponseSchema)).switch,
    onSettled: () => client.invalidateQueries({ queryKey: keys.switches }),
  });
}

/** 照明・スイッチの名前・部屋を変える（管理者）。置く物そのものは替えられない（外して、置き直す）。 */
export function useUpdateSwitch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...json }: UpdateSwitchRequest & { id: string }): Promise<Switch> =>
      (await call(api.switches[":id"].$patch({ param: { id }, json }), switchResponseSchema))
        .switch,
    onSettled: () => client.invalidateQueries({ queryKey: keys.switches }),
  });
}

export function useDeleteSwitch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(api.switches[":id"].$delete({ param: { id } })),
    onSettled: () => client.invalidateQueries({ queryKey: keys.switches }),
  });
}

/**
 * カメラの映像のつなぎ（WebRTC）。画面の offer を送り、HA の answer と候補の流れ（NDJSON）を受ける。
 * 流れを閉じる（`signal` を abort する）と、api が HA の側のつなぎも閉じる。
 */
export function openCameraWebRtc(
  id: string,
  offer: string,
  signal: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  return openStream(
    api.cameras[":id"].webrtc.$post({ param: { id }, json: { offer } }, { init: { signal } }),
  );
}

/**
 * 家の人（ログインしたことのある利用者）。通話の宛先に出す。
 * いま画面を開いているかは、合図で分かる（`useUserPresence`）。
 */
export function usePeople() {
  return useQuery({
    queryKey: keys.people,
    queryFn: async () => (await call(api.users.$get(), listPeopleResponseSchema)).users,
    refetchInterval: LIST_REFRESH_MS,
  });
}

/**
 * 家の中で、いま続いている通話と放送（誰が、どことつないでいるか）。
 * 変わるたびに、合図（`changed` の `calls`）で取り直す。古い api には無いので、その時は、空のまま。
 */
export function useOngoingCalls() {
  return useQuery({
    queryKey: keys.ongoingCalls,
    queryFn: async () => (await call(api.calls.ongoing.$get(), ongoingCallsResponseSchema)).calls,
    refetchInterval: LIST_REFRESH_MS,
    retry: false,
  });
}

/**
 * 自分（この端末・この人）への不在着信（出られなかった呼び出し。新しい順）。
 * 通話が変わるたびと、ほかの画面で片付けた時に、合図（`changed` の `calls`）で取り直す。古い api には無いので、その時は、空のまま。
 */
export function useMissedCalls(enabled = true) {
  return useQuery({
    queryKey: keys.missedCalls,
    queryFn: async () => (await call(api.calls.missed.$get(), missedCallsResponseSchema)).calls,
    enabled,
    refetchInterval: LIST_REFRESH_MS,
    retry: false,
  });
}

/** 不在着信を「見た」として片付ける。`until` までに始まった物（見えていた物）だけ。 */
export function useDismissMissedCalls() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (until: string) => call(api.calls.missed.dismiss.$post({ json: { until } })),
    // 待たずに消す（届かなければ、取り直した時に戻る）
    onMutate: (until) => {
      client.setQueryData<MissedCall[]>(keys.missedCalls, (current) =>
        current?.filter((each) => Date.parse(each.at) > Date.parse(until)),
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.missedCalls }),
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

// --- LLM（部屋の絵の候補・ホームの配置の案） ---

/**
 * LLM が使えるか（管理者だけ。api に、接続先が入れてあるか）。「絵を作る」「案を作る」を出すかを決める。
 * 分からない間・古い api（この口が無い）では、undefined（出さない）。
 */
export function useLlmAvailable(enabled = true): boolean | undefined {
  const { data } = useQuery({
    queryKey: keys.llm,
    queryFn: async () => (await call(api.llm.$get(), llmStatusResponseSchema)).llm.available,
    enabled,
    // 接続先は、api を起こし直すまで変わらない
    staleTime: 5 * 60_000,
    retry: false,
  });
  return data;
}

/**
 * 部屋の絵の候補を、LLM に作らせる（管理者）。何も保存しない。時間がかかる（長い時は 1 分ほど）。
 * `fit` は、返ってきた絵（SVG）を、渡す前に整える仕事（余白を切り詰める。画面の側の物）。
 */
export function useRoomPictures(fit?: (svg: string) => Promise<string>) {
  return useMutation({
    mutationFn: async (request: RoomPicturesRequest): Promise<RoomPicture[]> => {
      const { pictures } = await call(
        api.llm["room-pictures"].$post({ json: request }),
        roomPicturesResponseSchema,
      );
      if (fit === undefined) return pictures;
      return Promise.all(pictures.map(async (picture) => ({ svg: await fit(picture.svg) })));
    },
  });
}

/**
 * ホームの配置の案を、LLM に作らせる（管理者）。何も保存しない。時間がかかる（10 秒ほど。長い時は 1 分ほど）。
 * 返ってくる案（1 つから 3 つ）は、どれも、api が、配置の決まり（重ならない・はみ出さない・小さすぎない）で確かめた物。
 */
export function useHomeLayoutProposals() {
  return useMutation({
    mutationFn: async (request: HomeLayoutProposalsRequest): Promise<HomeLayout[]> =>
      (
        await call(
          api.llm["home-layouts"].$post({ json: request }),
          homeLayoutProposalsResponseSchema,
        )
      ).layouts,
  });
}

// --- ホームの画面（配置・設定・写真・天気・ニュース） ---

/** ホームの画面の全部（配置・設定・写真の一覧）。変わるたびに、合図（`changed` の `home`）で取り直す。 */
export function useHome(enabled = true) {
  return useQuery({
    queryKey: keys.home,
    queryFn: async () => (await call(api.home.$get(), homeResponseSchema)).home,
    enabled,
    refetchInterval: LIST_REFRESH_MS,
  });
}

/** 天気とニュースを、画面が取り直す間隔（api が答えを覚えているので、外へは、もっと間を空けて尋ねる）。 */
const FEED_REFRESH_MS = 5 * 60_000;

/** 選んでいない（404）のは、繰り返しても同じ。取れない（502）時は、次の取り直しを待つ。 */
const feedQuery = { refetchInterval: FEED_REFRESH_MS, staleTime: 60_000, retry: false } as const;

/** Home Assistant にある天気の一覧と、HA とのつながり（管理者が、天気の出どころを選ぶ）。 */
export function useWeatherSources(enabled = true) {
  return useQuery({
    queryKey: keys.weatherSources,
    queryFn: () => call(api.home.weather.sources.$get(), weatherSourcesResponseSchema),
    enabled,
    refetchInterval: 10_000,
    retry: false,
  });
}

/** Home Assistant にあるニュースのフィードの一覧と、HA とのつながり（管理者が、出すフィードを選ぶ）。 */
export function useNewsSources(enabled = true) {
  return useQuery({
    queryKey: keys.newsSources,
    queryFn: () => call(api.home.news.sources.$get(), newsSourcesResponseSchema),
    enabled,
    refetchInterval: 10_000,
    retry: false,
  });
}

/** 天気予報。`enabled` は、管理者が天気の出どころを選んでいる時だけ true にする。 */
export function useWeather(enabled: boolean) {
  return useQuery({
    queryKey: keys.weather,
    queryFn: async () => (await call(api.home.weather.$get(), weatherResponseSchema)).weather,
    enabled,
    ...feedQuery,
  });
}

/** ニュースの見出し。`enabled` は、管理者がフィードを選んでいる時だけ true にする。 */
export function useNews(enabled: boolean) {
  return useQuery({
    queryKey: keys.news,
    queryFn: async () => (await call(api.home.news.$get(), newsResponseSchema)).news,
    enabled,
    ...feedQuery,
  });
}

/** ホームの配置を、丸ごと入れ替える。 */
export function useSaveHomeLayout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (layout: HomeLayout): Promise<Home> =>
      (await call(api.home.layout.$put({ json: { layout } }), homeResponseSchema)).home,
    onSuccess: (home) => client.setQueryData(keys.home, home),
    onSettled: () => client.invalidateQueries({ queryKey: keys.home }),
  });
}

/** ホームの設定（天気の場所・ニュースの出どころ・写真を替える間隔）を変える。 */
export function useUpdateHomeSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (json: UpdateHomeSettingsRequest): Promise<Home> =>
      (await call(api.home.settings.$patch({ json }), homeResponseSchema)).home,
    onSuccess: (home) => client.setQueryData(keys.home, home),
    onSettled: () => refreshHome(client),
  });
}

/** 写真立てに、写真を 1 枚足す。 */
export function useAddHomePhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (photo: Blob): Promise<Home> =>
      // 本文は、写真そのもの（形式は、ブラウザが Blob から付ける）
      (await call(api.home.photos.$post({}, { init: { body: photo } }), homeResponseSchema)).home,
    onSuccess: (home) => client.setQueryData(keys.home, home),
    onSettled: () => client.invalidateQueries({ queryKey: keys.home }),
  });
}

/** 写真立てから、写真を 1 枚外す。 */
export function useDeleteHomePhoto() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(api.home.photos[":id"].$delete({ param: { id } })),
    onSettled: () => client.invalidateQueries({ queryKey: keys.home }),
  });
}

/**
 * 写真立ての写真を、`<img>` に渡せる URL で返す。まだ読めていない間は undefined。
 * `<img src>` に api の URL を直接は書かない: タブレットのアプリは、端末トークンのヘッダを付けないと取れない。
 */
export function useHomePhoto(photoId: string | null | undefined): string | undefined {
  const { data } = useQuery({
    queryKey: keys.homePhoto(photoId ?? ""),
    enabled: typeof photoId === "string",
    queryFn: async () =>
      URL.createObjectURL(
        await download(api.home.photos[":id"].$get({ param: { id: photoId ?? "" } })),
      ),
    // 写真は、入れ替わらない（入れ替える時は、消して足す）
    staleTime: Number.POSITIVE_INFINITY,
  });
  return data;
}

/** 合図で「ホームの画面が変わった」と知った時に、取り直す（場所や出どころが変わると、天気とニュースも変わる）。 */
export function refreshHome(client: QueryClient): void {
  client.invalidateQueries({ queryKey: keys.home });
  client.invalidateQueries({ queryKey: keys.weather });
  client.invalidateQueries({ queryKey: keys.news });
  client.invalidateQueries({ queryKey: keys.quakeSource });
}

/**
 * 地震の知らせの口（P2P地震情報の WebSocket の URL）。端末（タブレット）だけが取る。受けない設定の間は null。
 * 管理者が設定を変えると、`home` の合図で取り直す。
 */
export function useQuakeSource(enabled: boolean) {
  return useQuery({
    queryKey: keys.quakeSource,
    queryFn: async () => (await call(api.home.quake.$get(), quakeSourceResponseSchema)).quake.url,
    enabled,
    refetchInterval: LIST_REFRESH_MS,
  });
}

/** タブレットが P2P地震情報から受けた物を、api に渡す（api が、つなげなかったタブレットへ配る）。 */
export async function relayQuake(message: unknown): Promise<void> {
  await call(api.home.quake.$post({ json: { message } }));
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

/** 合図で「家の音が変わった」と知った時に、取り直す（家の音と、サウンドパネルの効果音）。 */
export function refreshSounds(client: QueryClient): void {
  client.invalidateQueries({ queryKey: keys.sounds });
  client.invalidateQueries({ queryKey: keys.soundEffects });
}

/** サウンドパネルの効果音（初めから入っている物と、管理者が入れた物）。 */
export function useSoundEffects(enabled = true) {
  return useQuery({
    queryKey: keys.soundEffects,
    queryFn: async () =>
      (await call(api.sounds.effects.$get(), soundEffectListResponseSchema)).effects,
    enabled,
    refetchInterval: LIST_REFRESH_MS,
  });
}

/** 管理者が入れた効果音の中身を取る。 */
export async function fetchSoundEffectFile(
  effect: Extract<SoundEffect, { kind: "file" }>,
): Promise<ArrayBuffer> {
  const request = api.sounds.effects[":id"].file.$get({
    param: { id: effect.id },
    query: { v: effect.version },
  });
  return (await download(request)).arrayBuffer();
}

/** 効果音を入れる（管理者）。本文は、音そのもの。 */
export function useAddSoundEffect() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, file }: { name: string; file: Blob }): Promise<SoundEffect> => {
      const request = api.sounds.effects.$post({ query: { name } }, { init: { body: file } });
      return (await call(request, soundEffectResponseSchema)).effect;
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.soundEffects }),
  });
}

/** 入れた効果音を外す（管理者）。 */
export function useDeleteSoundEffect() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(api.sounds.effects[":id"].$delete({ param: { id } })),
    onSettled: () => client.invalidateQueries({ queryKey: keys.soundEffects }),
  });
}

/** 部屋のタブレットで、効果音を鳴らす。鳴らしたタブレットの数を返す。 */
/** 効果音を鳴らす。宛先は、部屋（その部屋のタブレットの全部）か、タブレット 1 台。 */
export function usePlaySoundEffect() {
  return useMutation({
    mutationFn: async ({
      effectId,
      target,
    }: {
      effectId: string;
      target: { roomId: string } | { deviceId: string };
    }) =>
      (
        await call(
          api.sounds.effects[":id"].play.$post({ param: { id: effectId }, json: target }),
          playSoundEffectResponseSchema,
        )
      ).played,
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

/** 送り主を確かめ直す。端末が削除されていれば、`fetchMe` がトークンを捨て、キオスクは登録の番号に戻る。 */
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
/** 人の一覧を取り直す（人が増えた・名前が変わった・合図がつながり直した）。 */
export function refreshPeople(client: QueryClient): void {
  client.invalidateQueries({ queryKey: keys.people });
}

/** 続いている通話と、不在着信を取り直す（通話が変わった・不在着信を片付けた・合図がつながり直した）。 */
export function refreshOngoingCalls(client: QueryClient): void {
  client.invalidateQueries({ queryKey: keys.ongoingCalls });
  client.invalidateQueries({ queryKey: keys.missedCalls });
}

/** カメラの一覧を取り直す（カメラが変わった・合図がつながり直した）。 */
export function refreshCameras(client: QueryClient): void {
  client.invalidateQueries({ queryKey: keys.cameras });
}

/** 照明とスイッチの一覧を取り直す（点いた・消えた・置き換えた・合図がつながり直した）。 */
export function refreshSwitches(client: QueryClient): void {
  client.invalidateQueries({ queryKey: keys.switches });
}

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
