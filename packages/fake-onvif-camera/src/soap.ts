// SOAP 1.2 の封筒・誤り（Fault）と、WS-Security の UsernameToken（ONVIF のカメラの認証）。
import { createHash, timingSafeEqual } from "node:crypto";
import { child, el, path, type XmlElement } from "./xml";

export const NS = {
  env: "http://www.w3.org/2003/05/soap-envelope",
  tt: "http://www.onvif.org/ver10/schema",
  tds: "http://www.onvif.org/ver10/device/wsdl",
  trt: "http://www.onvif.org/ver10/media/wsdl",
  tptz: "http://www.onvif.org/ver20/ptz/wsdl",
  ter: "http://www.onvif.org/ver10/error",
} as const;

const PASSWORD_DIGEST =
  "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest";

export type SoapReply = { status: number; body: string };

/** 答えの封筒（中身は、書き上げた XML の切れ）。 */
export function envelope(body: string): string {
  const xmlns = Object.entries(NS)
    .map(([prefix, uri]) => ` xmlns:${prefix}="${uri}"`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<env:Envelope${xmlns}><env:Body>${body}</env:Body></env:Envelope>`;
}

/** 誤りの答え。Sender（頼み方が悪い）は HTTP 400、Receiver（カメラの側）は 500（SOAP 1.2 の HTTP の決まり）。 */
export class SoapFault extends Error {
  constructor(
    readonly code: "Sender" | "Receiver",
    readonly subcodes: string[],
    readonly reason: string,
  ) {
    super(reason);
  }

  reply(): SoapReply {
    // 下位の code は、入れ子にする（env:Subcode の中に env:Subcode）
    const subcode = this.subcodes.reduceRight<string | undefined>(
      (inner, value) =>
        el("env:Subcode", null, [el("env:Value", null, `ter:${value}`), ...(inner ? [inner] : [])]),
      undefined,
    );
    const body = el("env:Fault", null, [
      el("env:Code", null, [
        el("env:Value", null, `env:${this.code}`),
        ...(subcode ? [subcode] : []),
      ]),
      el("env:Reason", null, [el("env:Text", { "xml:lang": "en" }, this.reason)]),
    ]);
    return { status: this.code === "Sender" ? 400 : 500, body: envelope(body) };
  }
}

export const notAuthorized = () =>
  new SoapFault("Sender", ["NotAuthorized"], "Sender not Authorized");
export const notSupported = (operation: string) =>
  new SoapFault(
    "Receiver",
    ["ActionNotSupported"],
    `Optional Action Not Implemented: ${operation}`,
  );
export const invalidArg = (subcode: string, reason: string) =>
  new SoapFault("Sender", ["InvalidArgVal", subcode], reason);

export type UsernameToken = {
  username: string;
  password: string;
  /** PasswordDigest（無ければ PasswordText） */
  digest: boolean;
  nonce: string;
  created: string;
};

/** 封筒の頭から、UsernameToken を取り出す（無ければ null）。 */
export function usernameToken(envelopeRoot: XmlElement): UsernameToken | null {
  const token = path(child(envelopeRoot, "Header"), "Security", "UsernameToken");
  if (token === undefined) return null;
  const password = child(token, "Password");
  return {
    username: child(token, "Username")?.text.trim() ?? "",
    password: password?.text.trim() ?? "",
    digest: password?.attrs.Type === PASSWORD_DIGEST,
    nonce: child(token, "Nonce")?.text.trim() ?? "",
    created: child(token, "Created")?.text.trim() ?? "",
  };
}

/** PasswordDigest = Base64(SHA-1(nonce + created + password))。nonce は Base64 を解いたバイト列。 */
export function passwordDigest(nonce: string, created: string, password: string): string {
  return createHash("sha1")
    .update(Buffer.from(nonce, "base64"))
    .update(created, "utf8")
    .update(password, "utf8")
    .digest("base64");
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

/** UsernameToken が、この利用者とパスワードに合うか。 */
export function verifyToken(token: UsernameToken, username: string, password: string): boolean {
  if (!sameText(token.username, username)) return false;
  const expected = token.digest ? passwordDigest(token.nonce, token.created, password) : password;
  return sameText(token.password, expected);
}
