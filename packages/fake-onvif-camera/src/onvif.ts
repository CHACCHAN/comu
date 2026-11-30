// ONVIF の 3 つのサービス（機器・映像の配信・パン/チルト）の、操作ごとの答え。
// Home Assistant の ONVIF の連携（と、その中の onvif-zeep-async）が呼ぶ物に応える。
// イベント（動きの検知など）と画質（Imaging）は持たない（GetServices・GetCapabilities にも出さない）。
import type { PanTilt, Vector } from "./pan-tilt";
import { invalidArg, NS, notSupported } from "./soap";
import { el, path, textOf, type XmlElement } from "./xml";

export type DeviceInfo = {
  /** 機器の名前（スコープの name に出す） */
  name: string;
  manufacturer: string;
  model: string;
  firmwareVersion: string;
  serialNumber: string;
  hardwareId: string;
  /** MAC アドレス（Home Assistant は、これを機器の一意の印にする） */
  mac: string;
  hostname: string;
};

export type OnvifContext = {
  info: DeviceInfo;
  /** 頼みが来た宛先（http://host:port）。XAddr は、ここから作る */
  base: string;
  /** GetStreamUri が返す URL */
  streamUri: string;
  width: number;
  height: number;
  fps: number;
  profileName: string;
  ptz: PanTilt;
  /** ContinuousMove に Timeout が無い時に、回り続ける長さ */
  defaultTimeoutMs: number;
  /** 操作の中身を書き添える（index.ts が、操作の名前と一緒にログに出す） */
  note: (detail: string) => void;
};

export const PROFILE_TOKEN = "profile_1";
const VIDEO_SOURCE_TOKEN = "video_source_1";
const VIDEO_SOURCE_CONFIG_TOKEN = "video_source_config_1";
const VIDEO_ENCODER_TOKEN = "video_encoder_1";
const PTZ_CONFIG_TOKEN = "ptz_config_1";
const PTZ_NODE_TOKEN = "ptz_node_1";
const MAX_TIMEOUT_MS = 60_000;

const SPACES = {
  position: "http://www.onvif.org/ver10/tptz/PanTiltSpaces/PositionGenericSpace",
  translation: "http://www.onvif.org/ver10/tptz/PanTiltSpaces/TranslationGenericSpace",
  velocity: "http://www.onvif.org/ver10/tptz/PanTiltSpaces/VelocityGenericSpace",
  speed: "http://www.onvif.org/ver10/tptz/PanTiltSpaces/GenericSpeedSpace",
};

export const XADDR = {
  device: "/onvif/device_service",
  media: "/onvif/media_service",
  ptz: "/onvif/ptz_service",
};

/** 頼みのうち、認証が無くても答える物（ONVIF の PRE_AUTH）。 */
export const PRE_AUTH = new Set([
  `${NS.tds}#GetSystemDateAndTime`,
  `${NS.tds}#GetCapabilities`,
  `${NS.tds}#GetServices`,
  `${NS.tds}#GetServiceCapabilities`,
  `${NS.tds}#GetHostname`,
  `${NS.tds}#GetWsdlUrl`,
]);

type Handler = (ctx: OnvifContext, request: XmlElement) => string;

// ---------- 形 ----------

const range = (min: number, max: number) =>
  [el("tt:Min", null, min), el("tt:Max", null, max)] as string[];

const space2d = (name: string, uri: string) =>
  el(`tt:${name}`, null, [
    el("tt:URI", null, uri),
    el("tt:XRange", null, range(-1, 1)),
    el("tt:YRange", null, range(-1, 1)),
  ]);

const ptzSpaces = () => [
  space2d("AbsolutePanTiltPositionSpace", SPACES.position),
  space2d("RelativePanTiltTranslationSpace", SPACES.translation),
  space2d("ContinuousPanTiltVelocitySpace", SPACES.velocity),
  el("tt:PanTiltSpeedSpace", null, [
    el("tt:URI", null, SPACES.speed),
    el("tt:XRange", null, range(0, 1)),
  ]),
];

function ptzConfiguration(tag: string): string {
  return el(`${tag}`, { token: PTZ_CONFIG_TOKEN }, [
    el("tt:Name", null, "PTZ"),
    el("tt:UseCount", null, 1),
    el("tt:NodeToken", null, PTZ_NODE_TOKEN),
    // ONVIF の決まりの綴り（Pant）のまま
    el("tt:DefaultAbsolutePantTiltPositionSpace", null, SPACES.position),
    el("tt:DefaultRelativePanTiltTranslationSpace", null, SPACES.translation),
    el("tt:DefaultContinuousPanTiltVelocitySpace", null, SPACES.velocity),
    el("tt:DefaultPTZSpeed", null, [el("tt:PanTilt", { x: 1, y: 1, space: SPACES.speed })]),
    el("tt:DefaultPTZTimeout", null, "PT10S"),
    el("tt:PanTiltLimits", null, [space2d("Range", SPACES.position)]),
  ]);
}

function videoSourceConfiguration(ctx: OnvifContext, tag: string): string {
  return el(tag, { token: VIDEO_SOURCE_CONFIG_TOKEN }, [
    el("tt:Name", null, "VideoSourceConfig"),
    el("tt:UseCount", null, 1),
    el("tt:SourceToken", null, VIDEO_SOURCE_TOKEN),
    el("tt:Bounds", { x: 0, y: 0, width: ctx.width, height: ctx.height }),
  ]);
}

function videoEncoderConfiguration(ctx: OnvifContext, tag: string): string {
  return el(tag, { token: VIDEO_ENCODER_TOKEN }, [
    el("tt:Name", null, "VideoEncoderConfig"),
    el("tt:UseCount", null, 1),
    el("tt:Encoding", null, "H264"),
    el("tt:Resolution", null, [el("tt:Width", null, ctx.width), el("tt:Height", null, ctx.height)]),
    el("tt:Quality", null, 4),
    el("tt:RateControl", null, [
      el("tt:FrameRateLimit", null, ctx.fps),
      el("tt:EncodingInterval", null, 1),
      el("tt:BitrateLimit", null, 1024),
    ]),
    el("tt:H264", null, [
      el("tt:GovLength", null, ctx.fps * 2),
      el("tt:H264Profile", null, "Main"),
    ]),
    el("tt:Multicast", null, [
      el("tt:Address", null, [el("tt:Type", null, "IPv4"), el("tt:IPv4Address", null, "0.0.0.0")]),
      el("tt:Port", null, 0),
      el("tt:TTL", null, 0),
      el("tt:AutoStart", null, false),
    ]),
    el("tt:SessionTimeout", null, "PT60S"),
  ]);
}

function profile(ctx: OnvifContext, tag: string): string {
  return el(tag, { token: PROFILE_TOKEN, fixed: true }, [
    el("tt:Name", null, ctx.profileName),
    videoSourceConfiguration(ctx, "tt:VideoSourceConfiguration"),
    videoEncoderConfiguration(ctx, "tt:VideoEncoderConfiguration"),
    ptzConfiguration("tt:PTZConfiguration"),
  ]);
}

function dateTime(date: Date): string {
  return el("tt:UTCDateTime", null, [
    el("tt:Time", null, [
      el("tt:Hour", null, date.getUTCHours()),
      el("tt:Minute", null, date.getUTCMinutes()),
      el("tt:Second", null, date.getUTCSeconds()),
    ]),
    el("tt:Date", null, [
      el("tt:Year", null, date.getUTCFullYear()),
      el("tt:Month", null, date.getUTCMonth() + 1),
      el("tt:Day", null, date.getUTCDate()),
    ]),
  ]);
}

const version = () => el("tds:Version", null, [el("tt:Major", null, 2), el("tt:Minor", null, 60)]);

// ---------- 頼みの読み方 ----------

function requireProfile(request: XmlElement): void {
  const token = textOf(request, "ProfileToken");
  if (token !== PROFILE_TOKEN) {
    throw invalidArg("NoProfile", `The requested profile token ${token ?? ""} does not exist`);
  }
}

/** `<tt:PanTilt x=".." y=".."/>` の値（無い軸は undefined）。 */
function vector(element: XmlElement | undefined): Partial<Vector> {
  const number = (value: string | undefined) => {
    if (value === undefined || value.trim() === "") return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  };
  return { pan: number(element?.attrs.x), tilt: number(element?.attrs.y) };
}

/** xs:duration（PT1S・PT0.5S・P0DT0H1M など）を ms に。読めなければ undefined。 */
export function parseDuration(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const match =
    /^P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(
      value.trim(),
    );
  if (!match || value.trim() === "P" || value.trim().endsWith("T")) return undefined;
  const [, y, mo, d, h, mi, s] = match.map((part) => Number(part ?? 0));
  return (
    ((((y ?? 0) * 365 + (mo ?? 0) * 30 + (d ?? 0)) * 24 + (h ?? 0)) * 3600 +
      (mi ?? 0) * 60 +
      (s ?? 0)) *
    1000
  );
}

/** ログに出す数（無い軸は -） */
const fmt = (value: number | undefined) => {
  if (value === undefined) return "-";
  const rounded = Math.round(value * 100) / 100;
  return (rounded === 0 ? 0 : rounded).toFixed(2);
};

function noteMove(ctx: OnvifContext, detail: string): void {
  const { pan, tilt } = ctx.ptz.position();
  ctx.note(`${detail}（頼まれた時の向き pan ${fmt(pan)} tilt ${fmt(tilt)}）`);
}

// ---------- 機器（device） ----------

const device: Record<string, Handler> = {
  GetSystemDateAndTime: () => {
    const now = new Date();
    return el("tds:GetSystemDateAndTimeResponse", null, [
      el("tds:SystemDateAndTime", null, [
        el("tt:DateTimeType", null, "NTP"),
        el("tt:DaylightSavings", null, false),
        el("tt:TimeZone", null, [el("tt:TZ", null, "UTC0")]),
        dateTime(now),
        dateTime(now).replaceAll("tt:UTCDateTime", "tt:LocalDateTime"),
      ]),
    ]);
  },
  // 時刻は合わせられる振りをする（Home Assistant の「時刻を合わせる」のボタン）
  SetSystemDateAndTime: () => el("tds:SetSystemDateAndTimeResponse", null),
  GetDeviceInformation: ({ info }) =>
    el("tds:GetDeviceInformationResponse", null, [
      el("tds:Manufacturer", null, info.manufacturer),
      el("tds:Model", null, info.model),
      el("tds:FirmwareVersion", null, info.firmwareVersion),
      el("tds:SerialNumber", null, info.serialNumber),
      el("tds:HardwareId", null, info.hardwareId),
    ]),
  GetServices: ({ base }) =>
    el("tds:GetServicesResponse", null, [
      el("tds:Service", null, [
        el("tds:Namespace", null, NS.tds),
        el("tds:XAddr", null, `${base}${XADDR.device}`),
        version(),
      ]),
      el("tds:Service", null, [
        el("tds:Namespace", null, NS.trt),
        el("tds:XAddr", null, `${base}${XADDR.media}`),
        version(),
      ]),
      el("tds:Service", null, [
        el("tds:Namespace", null, NS.tptz),
        el("tds:XAddr", null, `${base}${XADDR.ptz}`),
        version(),
      ]),
    ]),
  GetServiceCapabilities: () =>
    el("tds:GetServiceCapabilitiesResponse", null, [
      el("tds:Capabilities", null, [
        el("tds:Network", {
          IPFilter: false,
          ZeroConfiguration: false,
          IPVersion6: false,
          DynDNS: false,
          HostnameFromDHCP: false,
          NTP: 0,
        }),
        el("tds:Security", { UsernameToken: true, HttpDigest: false }),
        el("tds:System", {
          DiscoveryResolve: false,
          DiscoveryBye: false,
          RemoteDiscovery: false,
          SystemBackup: false,
          SystemLogging: false,
          FirmwareUpgrade: false,
        }),
      ]),
    ]),
  GetCapabilities: ({ base }, request) => {
    const categories = request.children
      .filter((c) => c.local === "Category")
      .map((c) => c.text.trim());
    const want = (name: string) =>
      categories.length === 0 || categories.includes("All") || categories.includes(name);
    if (categories.length > 0 && !["All", "Device", "Media", "PTZ"].some(want)) {
      throw notSupported(`GetCapabilities(${categories.join(",")})`);
    }
    const parts: string[] = [];
    if (want("Device")) {
      parts.push(
        el("tt:Device", null, [
          el("tt:XAddr", null, `${base}${XADDR.device}`),
          el("tt:Network", null, [
            el("tt:IPFilter", null, false),
            el("tt:ZeroConfiguration", null, false),
            el("tt:IPVersion6", null, false),
            el("tt:DynDNS", null, false),
          ]),
          el("tt:System", null, [
            el("tt:DiscoveryResolve", null, false),
            el("tt:DiscoveryBye", null, false),
            el("tt:RemoteDiscovery", null, false),
            el("tt:SystemBackup", null, false),
            el("tt:SystemLogging", null, false),
            el("tt:FirmwareUpgrade", null, false),
            el("tt:SupportedVersions", null, [el("tt:Major", null, 2), el("tt:Minor", null, 60)]),
          ]),
        ]),
      );
    }
    if (want("Media")) {
      parts.push(
        el("tt:Media", null, [
          el("tt:XAddr", null, `${base}${XADDR.media}`),
          el("tt:StreamingCapabilities", null, [
            el("tt:RTPMulticast", null, false),
            el("tt:RTP_TCP", null, true),
            el("tt:RTP_RTSP_TCP", null, true),
          ]),
        ]),
      );
    }
    if (want("PTZ")) parts.push(el("tt:PTZ", null, [el("tt:XAddr", null, `${base}${XADDR.ptz}`)]));
    return el("tds:GetCapabilitiesResponse", null, [el("tds:Capabilities", null, parts)]);
  },
  GetNetworkInterfaces: ({ info }) =>
    el("tds:GetNetworkInterfacesResponse", null, [
      el("tds:NetworkInterfaces", { token: "eth0" }, [
        el("tt:Enabled", null, true),
        el("tt:Info", null, [
          el("tt:Name", null, "eth0"),
          el("tt:HwAddress", null, info.mac),
          el("tt:MTU", null, 1500),
        ]),
        el("tt:IPv4", null, [
          el("tt:Enabled", null, true),
          el("tt:Config", null, [el("tt:DHCP", null, true)]),
        ]),
      ]),
    ]),
  GetScopes: ({ info }) => {
    const scopes = [
      "onvif://www.onvif.org/type/video_encoder",
      "onvif://www.onvif.org/type/ptz",
      "onvif://www.onvif.org/Profile/Streaming",
      `onvif://www.onvif.org/name/${encodeURIComponent(info.name)}`,
      `onvif://www.onvif.org/hardware/${encodeURIComponent(info.model)}`,
      `onvif://www.onvif.org/MAC/${info.mac}`,
    ];
    return el(
      "tds:GetScopesResponse",
      null,
      scopes.map((scope) =>
        el("tds:Scopes", null, [el("tt:ScopeDef", null, "Fixed"), el("tt:ScopeItem", null, scope)]),
      ),
    );
  },
  GetHostname: ({ info }) =>
    el("tds:GetHostnameResponse", null, [
      el("tds:HostnameInformation", null, [
        el("tt:FromDHCP", null, false),
        el("tt:Name", null, info.hostname),
      ]),
    ]),
  // 再起動のボタン（Home Assistant にある）。何もしない
  SystemReboot: () => el("tds:SystemRebootResponse", null, [el("tds:Message", null, "Rebooting")]),
};

// ---------- 映像の配信（media） ----------

const media: Record<string, Handler> = {
  GetServiceCapabilities: () =>
    el("trt:GetServiceCapabilitiesResponse", null, [
      // 静止画（SnapshotUri）は無い。Home Assistant は、映像から静止画を作る
      el(
        "trt:Capabilities",
        { SnapshotUri: false, Rotation: false, VideoSourceMode: false, OSD: false },
        [
          el("trt:ProfileCapabilities", { MaximumNumberOfProfiles: 1 }),
          el("trt:StreamingCapabilities", {
            RTPMulticast: false,
            RTP_TCP: true,
            RTP_RTSP_TCP: true,
            NonAggregateControl: false,
            NoRTSPStreaming: false,
          }),
        ],
      ),
    ]),
  GetProfiles: (ctx) => el("trt:GetProfilesResponse", null, [profile(ctx, "trt:Profiles")]),
  GetProfile: (ctx, request) => {
    requireProfile(request);
    return el("trt:GetProfileResponse", null, [profile(ctx, "trt:Profile")]);
  },
  GetStreamUri: (ctx, request) => {
    requireProfile(request);
    return el("trt:GetStreamUriResponse", null, [
      el("trt:MediaUri", null, [
        el("tt:Uri", null, ctx.streamUri),
        el("tt:InvalidAfterConnect", null, false),
        el("tt:InvalidAfterReboot", null, false),
        el("tt:Timeout", null, "PT0S"),
      ]),
    ]);
  },
  GetVideoSources: (ctx) =>
    el("trt:GetVideoSourcesResponse", null, [
      el("trt:VideoSources", { token: VIDEO_SOURCE_TOKEN }, [
        el("tt:Framerate", null, ctx.fps),
        el("tt:Resolution", null, [
          el("tt:Width", null, ctx.width),
          el("tt:Height", null, ctx.height),
        ]),
      ]),
    ]),
  GetVideoSourceConfigurations: (ctx) =>
    el("trt:GetVideoSourceConfigurationsResponse", null, [
      videoSourceConfiguration(ctx, "trt:Configurations"),
    ]),
  GetVideoEncoderConfigurations: (ctx) =>
    el("trt:GetVideoEncoderConfigurationsResponse", null, [
      videoEncoderConfiguration(ctx, "trt:Configurations"),
    ]),
};

// ---------- パン・チルト（ptz） ----------

function ptzNode(tag: string): string {
  return el(tag, { token: PTZ_NODE_TOKEN, FixedHomePosition: false }, [
    el("tt:Name", null, "PTZ"),
    el("tt:SupportedPTZSpaces", null, ptzSpaces()),
    el("tt:MaximumNumberOfPresets", null, 0),
    el("tt:HomeSupported", null, false),
  ]);
}

function requireConfiguration(request: XmlElement, field: string): void {
  const token = textOf(request, field);
  if (token !== PTZ_CONFIG_TOKEN) {
    throw invalidArg("NoConfig", `The requested configuration ${token ?? ""} does not exist`);
  }
}

const ptz: Record<string, Handler> = {
  GetServiceCapabilities: () =>
    el("tptz:GetServiceCapabilitiesResponse", null, [
      el("tptz:Capabilities", {
        EFlip: false,
        Reverse: false,
        GetCompatibleConfigurations: false,
      }),
    ]),
  GetNodes: () => el("tptz:GetNodesResponse", null, [ptzNode("tptz:PTZNode")]),
  GetNode: (_, request) => {
    const token = textOf(request, "NodeToken");
    if (token !== PTZ_NODE_TOKEN) {
      throw invalidArg("NoEntity", `The requested node ${token ?? ""} does not exist`);
    }
    return el("tptz:GetNodeResponse", null, [ptzNode("tptz:PTZNode")]);
  },
  GetConfigurations: () =>
    el("tptz:GetConfigurationsResponse", null, [ptzConfiguration("tptz:PTZConfiguration")]),
  GetConfiguration: (_, request) => {
    requireConfiguration(request, "PTZConfigurationToken");
    return el("tptz:GetConfigurationResponse", null, [ptzConfiguration("tptz:PTZConfiguration")]);
  },
  GetConfigurationOptions: (_, request) => {
    requireConfiguration(request, "ConfigurationToken");
    return el("tptz:GetConfigurationOptionsResponse", null, [
      el("tptz:PTZConfigurationOptions", null, [
        el("tt:Spaces", null, ptzSpaces()),
        el("tt:PTZTimeout", null, [el("tt:Min", null, "PT1S"), el("tt:Max", null, "PT60S")]),
      ]),
    ]);
  },
  GetPresets: (_, request) => {
    requireProfile(request);
    return el("tptz:GetPresetsResponse", null, []);
  },
  GetStatus: (ctx, request) => {
    requireProfile(request);
    const { pan, tilt } = ctx.ptz.position();
    const moving = ctx.ptz.moving();
    return el("tptz:GetStatusResponse", null, [
      el("tptz:PTZStatus", null, [
        el("tt:Position", null, [el("tt:PanTilt", { x: pan, y: tilt, space: SPACES.position })]),
        el("tt:MoveStatus", null, [el("tt:PanTilt", null, moving ? "MOVING" : "IDLE")]),
        el("tt:UtcTime", null, new Date().toISOString().replace(/\.\d+Z$/, "Z")),
      ]),
    ]);
  },
  AbsoluteMove: (ctx, request) => {
    requireProfile(request);
    const target = vector(path(request, "Position", "PanTilt"));
    ctx.ptz.moveTo(target, vector(path(request, "Speed", "PanTilt")));
    noteMove(ctx, `→ pan ${fmt(target.pan)} tilt ${fmt(target.tilt)}`);
    return el("tptz:AbsoluteMoveResponse", null);
  },
  RelativeMove: (ctx, request) => {
    requireProfile(request);
    const delta = vector(path(request, "Translation", "PanTilt"));
    ctx.ptz.moveBy(delta, vector(path(request, "Speed", "PanTilt")));
    noteMove(ctx, `pan ${fmt(delta.pan)} tilt ${fmt(delta.tilt)}`);
    return el("tptz:RelativeMoveResponse", null);
  },
  ContinuousMove: (ctx, request) => {
    requireProfile(request);
    const velocity = vector(path(request, "Velocity", "PanTilt"));
    const requested = parseDuration(textOf(request, "Timeout"));
    const timeout = Math.min(MAX_TIMEOUT_MS, requested ?? ctx.defaultTimeoutMs);
    ctx.ptz.moveContinuously(velocity, timeout);
    noteMove(
      ctx,
      `速さ pan ${fmt(velocity.pan)} tilt ${fmt(velocity.tilt)}・${timeout / 1000} 秒まで`,
    );
    return el("tptz:ContinuousMoveResponse", null);
  },
  Stop: (ctx, request) => {
    requireProfile(request);
    // PanTilt が false の時は、ズームだけを止める頼み（ズームは無いので、何もしない）
    if (textOf(request, "PanTilt") !== "false") ctx.ptz.stop();
    noteMove(ctx, "止めた");
    return el("tptz:StopResponse", null);
  },
};

const SERVICES: Record<string, Record<string, Handler>> = {
  [NS.tds]: device,
  [NS.trt]: media,
  [NS.tptz]: ptz,
};

/** 操作の答え（封筒の中身）。持たない操作は、SOAP の誤り（ActionNotSupported）を投げる。 */
export function answer(ctx: OnvifContext, request: XmlElement): string {
  const handler = SERVICES[request.ns]?.[request.local];
  if (handler === undefined) throw notSupported(request.local);
  return handler(ctx, request);
}
