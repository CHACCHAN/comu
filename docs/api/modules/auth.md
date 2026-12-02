# auth（`apps/api/src/modules/auth/`）

> 利用者のログイン。OIDC（Authorization Code + PKCE）を api が受け持ち、ブラウザには HttpOnly の Cookie だけを渡す。
> セッションは Redis、利用者は `users` の表。通話の宛先に出す「人の一覧」も、ここが出す。

## 役目

- OIDC の IdP（本番は Authentik、開発と試験は作り物の `packages/fake-oidc`）へ送り、戻ってきた ID トークンを確かめる。
- 利用者を `users` に書き（ログインのたびに、IdP のいまの値で書き直す）、セッションを作る。
- セッションの Cookie から、送り主（利用者）を決める（`resolveSessionPrincipal`。呼ぶのは `src/app.ts`）。
- 人の一覧（`GET /api/users`）を返す。

受け持たない事:

- 端末（タブレット）の送り主を決める事（[devices](devices.md)）。
- 「管理者か」を確かめて断る事（`platform/principal.ts` の `requireAdmin`。ここは、`isAdmin` を**決める**だけ）。
- 在席（その人が、いま画面を開いているか）。それは [realtime](realtime.md)。
- 利用者を作る・消す・権限を変える画面。利用者は IdP が持ち、comu は、ログインした人を写すだけ。

## 中身

| ファイル | すること |
| --- | --- |
| `index.ts` | 出口。`authRoutes`・`resolveSessionPrincipal`・`listUsers`・`userRoutes` |
| `oidc.ts` | IdP とのやりとり（`openid-client`）。設定の読み込み（`lazyRetry`）・`beginLogin`・`completeLogin`・`identityFromClaims`・`isLoopbackHttp`・`redirectUri` |
| `routes.ts` | `/api/auth` のルート（`login`・`callback`・`logout`）。ログインの途中の状態（Redis）・戻り先の確かめ（`safeReturnTo`）・`users` への upsert |
| `session.ts` | セッション。`startSession`・`endSession`・`resolveSessionPrincipal`。Cookie の名前は `SESSION_COOKIE`（`comu_session`） |
| `users.ts` | `listUsers()` と `/api/users` のルート |
| `auth.test.ts`・`oidc.test.ts`・`idp-down.test.ts` | 試験（下の「試験」） |
| `idp-down.fixture.ts` | `idp-down.test.ts` が、別のプロセスで動かす物（試験そのものではない） |

## 外との約束

### `index.ts` が出す物

| 名前 | 何か | 使う所 |
| --- | --- | --- |
| `authRoutes` | `/api/auth` に載せる Hono | `src/app.ts` |
| `userRoutes` | `/api/users` に載せる Hono | `src/app.ts` |
| `resolveSessionPrincipal(c)` | Cookie から利用者（`UserPrincipal`）を決める。無ければ `null` | `src/app.ts` の、送り主を決めるミドルウェア（`Authorization` ヘッダが**無い**時だけ呼ばれる） |
| `listUsers()` | 全部の利用者の `{ id, name }`（名前の順） | `src/app.ts` が、`calls` の ports（`listUsers`）に渡す |

### HTTP の道

| 道 | 誰が呼べるか | 受ける物 | 返す物 |
| --- | --- | --- | --- |
| `GET /api/auth/login` | 誰でも（ブラウザの画面遷移） | 問い `returnTo`（無くてよい。ログインの後に戻る、comu の中の道） | 302 で IdP の authorize の URL へ。Cookie `comu_login` を付ける。始められなければ 302 で `/?login=failed` |
| `GET /api/auth/callback` | 誰でも（IdP から戻ってきたブラウザ） | 問い `code`・`state`（IdP が付ける）と、Cookie `comu_login` | 通れば 302 で `returnTo` へ。Cookie `comu_session` を付ける。通らなければ 302 で `/?login=failed`。どちらでも `comu_login` は消す |
| `POST /api/auth/logout` | 誰でも（ログインしていなくても、失敗しない） | 本文は無い | 204。セッションを消し、Cookie `comu_session` も消す |
| `GET /api/users` | `requirePrincipal`（利用者も端末も） | — | 200 `listPeopleResponseSchema`（`{ users: [{ id, name }] }`。名前の順） |

失敗の `code`:

| 道 | `code` |
| --- | --- |
| `GET /api/auth/login` | `returnTo` が文字列でなければ 400 `invalid_request`。ほかの失敗は、JSON ではなく `/?login=failed` へ戻す |
| `GET /api/auth/callback` | JSON の失敗は返さない（全部 `/?login=failed`）。訳は、api のログにだけ出す |
| `POST /api/auth/logout` | 別のサイトからのフォームの送信は、`src/app.ts` の CSRF の検査が 403 `forbidden` で断る |
| `GET /api/users` | 送り主が無ければ 401 `unauthenticated` |

`login` と `callback` が JSON を返さないのは、**ブラウザの画面遷移**だから（`fetch` ではない）。画面は、`/` を開いた送り主を、問い合わせを持ったまま `/ui` へ送り（`apps/web/src/App.tsx` の `Dispatch`）、ログインの画面（`apps/web/src/client/Login.tsx`）が、`login=failed` を見て、できなかった事を出す。`returnTo` は、ログインの画面が、いまの道（`/ui`）から作る。ログインの入口の URL は、`apps/web/src/api.ts` が `/api/auth/login?returnTo=…` で作る。

### Cookie

| 名前 | 中身 | 属性 | 期限 |
| --- | --- | --- | --- |
| `comu_session` | 32 バイトの乱数の base64url（43 文字）。**利用者の情報は入っていない** | `Path=/`・`HttpOnly`・`Secure`・`SameSite=Lax` | 30 日（`Max-Age`）。Redis の側は、使うたびに 30 日へ延びる（Cookie の `Max-Age` は、付け直さない） |
| `comu_login` | 32 バイトの乱数の base64url。ログインを始めたブラウザの印 | `Path=/api/auth`・`HttpOnly`・`Secure`・`SameSite=Lax` | 10 分。コールバックで、通っても通らなくても消す |

### イベント

| 向き | 名前 | いつ |
| --- | --- | --- |
| 出す | `users.changed` | ログインが通って `users` を書いた後（`routes.ts` の `upsertUser`）。**ログインのたびに**出す（名前が変わっていなくても）。`realtime` が、全部の画面へ `changed` の `users` を送り、画面が人の一覧を取り直す |
| 聞く | （無い） | |

### ports

無い（ほかのモジュールに頼む事が無い）。

### 持っているデータ

| 物 | 何か |
| --- | --- |
| 表 `users`（モデル `User`） | 利用者。`oidcSubject`（一意）・`name`・`email`・`isAdmin`・`lastLoginAt` |
| Redis `auth:session:<Cookie の値の SHA-256>` | セッション。中身は `userPrincipalSchema` の JSON。30 日・使うたびに延びる |
| Redis `auth:login:<state の SHA-256>` | ログインの途中の状態（`codeVerifier`・`nonce`・`returnTo`・`browserHash`）。10 分・1 度読むと消える |

→ [データ](../data.md)

## 動き

### ログイン（OIDC。Authorization Code + PKCE）

```mermaid
sequenceDiagram
  participant B as ブラウザ
  participant A as api（auth）
  participant R as Redis
  participant I as IdP（Authentik / fake-oidc）
  participant D as PostgreSQL
  B->>A: GET /api/auth/login?returnTo=/…
  A->>I: 設定を読む（初めの 1 度だけ。discovery）
  A->>R: SET auth:login:（state の SHA-256） { codeVerifier, nonce, returnTo, browserHash } EX 600
  A-->>B: 302 IdP の authorize へ ＋ Cookie comu_login
  B->>I: authorize（code_challenge・state・nonce・scope=openid profile email）
  I-->>B: 302 /api/auth/callback（code と state つき）
  B->>A: GET /api/auth/callback ＋ Cookie comu_login
  A->>R: GETDEL auth:login:（state の SHA-256）
  Note over A: comu_login の SHA-256 が browserHash と同じか
  A->>I: code と codeVerifier でトークンをもらう
  Note over A: ID トークンを確かめる（state・nonce・PKCE・署名）
  A->>D: users を upsert（oidcSubject で）
  A->>R: SET auth:session:（Cookie の値の SHA-256） 利用者 EX 30 日
  A-->>B: 302 returnTo へ ＋ Cookie comu_session（comu_login は消す）
```

順に:

1. **`GET /api/auth/login`**
   1. `returnTo` を `safeReturnTo` で確かめる。comu の中の道だけを通し、ほかは `/` にする。
   2. `beginLogin()`: PKCE の `codeVerifier`・`state`・`nonce` を作り、IdP の authorize の URL を作る（`redirect_uri` は `${PUBLIC_ORIGIN}/api/auth/callback`、`scope` は `openid profile email`、`code_challenge_method` は `S256`）。
   3. ブラウザの印（32 バイトの乱数）を作る。Redis に `auth:login:<state の SHA-256>` で、`codeVerifier`・`nonce`・`returnTo`・`browserHash`（印の SHA-256）を、10 分だけ置く。
   4. 印を Cookie `comu_login` で渡し、IdP へ 302。
2. **IdP** で、人がログインする（作り物の IdP では、「管理者」か「家族」を選ぶ）。
3. **`GET /api/auth/callback`**
   1. `comu_login` を読み、**先に消す**（通っても通らなくても）。
   2. `state` で、途中の状態を `GETDEL`（読むのと消すのを同時に）。無い・期限切れ・壊れている → 失敗。
   3. `comu_login` の SHA-256 が `browserHash` と違う → 失敗（ログインを始めたブラウザではない）。
   4. `completeLogin()`: `code` と `codeVerifier` でトークンをもらい、ID トークンを確かめる（`state`・`nonce`・PKCE・署名。IdP が `error=` を返していても、ここで throw する）。
   5. `identityFromClaims()`: ID トークンから、`subject`（`sub`）・`name`・`email`・`isAdmin` を決める。
   6. `upsertUser()`: `users` を `oidcSubject` で upsert（名前・メール・`isAdmin`・`lastLoginAt` を書き直す）。`users.changed` を出す。
   7. `startSession()`: 前のセッションの Cookie が付いていれば、その Redis の鍵を消す。新しい乱数を作り、Redis に利用者を置き、Cookie `comu_session` を付ける。
   8. `returnTo` へ 302。

### 名前と「管理者か」の決め方（`identityFromClaims`）

| 決める物 | 決め方 |
| --- | --- |
| `name` | ID トークンの `name` → 無ければ（空・空白だけも「無い」）`preferred_username` → それも無ければ `sub` |
| `email` | `email`（無ければ `null`） |
| `isAdmin` | `groups` が**配列**で、その中に `OIDC_ADMIN_GROUP`（既定は `comu-admins`）がある時だけ `true` |

`groups` が配列でない時（文字列など）は、管理者にしない。文字列の部分一致で、たまたま管理者にならないようにするため。

### リクエストごとに、利用者を決める（`resolveSessionPrincipal`）

1. Cookie `comu_session` を読む。無い・形が違う（43 文字の base64url でない）→ `null`（Redis は読まない）。
2. `GETEX auth:session:<SHA-256> EX 30 日`。読むのと、期限を延ばすのを、1 度に行う。無ければ `null`。
3. 中身を `userPrincipalSchema` で読む。読めない形（古い版が書いた物など）なら、その鍵を消して `null`。

返るのは、**ログインした時に Redis に置いた写し**（`userId`・`name`・`email`・`isAdmin`）。`users` の表は、リクエストごとには読まない。

### ログアウト（`POST /api/auth/logout`）

Cookie があれば、その Redis の鍵を消す。Cookie も消す（同じ属性で、空にして返す）。ログインしていなくても 204。

### IdP の設定の読み込み（`lazyRetry`）

- IdP の設定（discovery）は、**最初にログインが来た時**に読み、成功した結果を覚える。api の起動の時には読まない。
- 失敗は覚えない。次のログインで、もう 1 度読む。同時に来た分は、同じ 1 回を待つ。
- IdP が応えない時は、10 秒（`IDP_TIMEOUT_SECONDS`）で諦める。
- 平文の `http://` の issuer を許すのは、自分の機械（`localhost`・`127.0.0.1`・`[::1]`）だけ（`isLoopbackHttp`。開発と試験の作り物の IdP のため）。ほかの issuer には、`openid-client` の `allowInsecureRequests` を付けない。

## 決まりと、その訳

- **ブラウザには、トークンを渡さない。** ID トークンもアクセストークンも、api の中で使って捨てる（どこにも置かない）。ブラウザが持つのは、乱数の Cookie だけ。画面のスクリプトからは読めない（`HttpOnly`）。
- **Redis には、Cookie の値そのものを置かない（鍵は SHA-256）。** Redis を読めても、セッションを乗っ取れない。`comu_login` も、置くのは SHA-256（`browserHash`）だけ。
- **`state` は、そのまま鍵にしない（SHA-256 にする）。** 外から来る文字列なので、長さも中身も分からない物を、鍵の名前にしない。
- **`state` は 1 度しか使えない（`GETDEL`）。** 同じコールバックを 2 度送っても、同時に 2 つ来ても、通るのは 1 つ。失敗した時も、その `state` は、もう使えない。
- **`comu_login`（ブラウザの印）が要る訳: ログイン CSRF。** これが無いと、他人が、自分のコールバックの URL を踏ませて、相手を「自分の利用者」でログインさせられる。印は `Path=/api/auth` なので、ほかの api には付かない。
- **同じブラウザでログインを始め直すと、前の `state` は通らなくなる。** `comu_login` が上書きされ、前の `browserHash` と合わなくなるため。
- **戻り先（`returnTo`）は、comu の中の道だけ。** 外のサイトへ飛ばす踏み台にしない。`safeReturnTo` は、`/` で始まらない・`//` や `/\` で始まる・2000 文字より長い・`URL` で読み直すと origin が変わる・読み直した道が `//` で始まる（例: `/.//evil.example`）物を、全部 `/` にする。ブラウザと同じ読み方（`URL`）で確かめるので、タブや改行を挟んだ `//` も外として扱う。
- **コールバックの URL は、`PUBLIC_ORIGIN` から作り直す。** api はリバースプロキシ（Caddy・Ingress）の後ろにいるので、リクエストの URL は内側の物。IdP に渡した `redirect_uri` と合わせるため、`${redirectUri}${問い}` を作って `openid-client` に渡す。
- **IdP が止まっていても、api は起動できる。** 設定を起動の時に読まないので、IdP が後から起きても、api を起こし直さなくてよい（`idp-down.test.ts`）。
- **ログには、コールバックの URL や、エラーの中身を丸ごと出さない**（`describeError`）。URL には `code` が入っている。出すのは、エラーの名前・コード・文だけ。
- **ログインし直すと、前のセッションは消える。** 同じブラウザに、使われないセッションを残さない。
- **`listUsers` が出すのは、`id` と `name` だけ。** タブレットの画面にも出るので、メールや「管理者か」は入れない（`packages/shared` の `personSchema`）。
- **`GET /api/users` は、端末にも返す。** タブレットからも、人を呼び出せるようにするため。
- **`users.changed` は、ログインのたびに出る。** 名前が変わったかを比べていない。画面は、人の一覧を取り直すだけなので、困らない。

踏みやすい穴:

- **セッションの中の利用者は、ログインした時の写し。** IdP でグループを外しても・名前を変えても、次のログインまで、`isAdmin` も名前も変わらない（「まだの事」）。
- **Cookie は `Secure`。** `http://` の入口では、ブラウザが Cookie を送らない。開発でも、入口は HTTPS（Caddy の `https://<COMU_DEV_HOST_IP>:8443`）を使う。
- **試験でログインを通す時は、`comu_login` をコールバックへ持って行く。** `app.request` は Cookie を覚えないので、`/login` の返事の `Set-Cookie` から取り出して、`/callback` のヘッダに付ける（`test/acceptance.ts` の `login` がその形）。
- **`Authorization` ヘッダが付いたリクエストでは、`resolveSessionPrincipal` は呼ばれない。** Cookie があっても、利用者にはならない（[api の全体](../README.md)）。

## 試験

`apps/api` の中で `bun test src/modules/auth`。作り物の IdP（`test/setup.ts` が立てる）と、本物の Redis・PostgreSQL を相手にする。

| ファイル | 確かめる事 |
| --- | --- |
| `auth.test.ts` | **流れ**: `/login` が PKCE・`state`・`nonce` を付けて IdP へ送り、途中の状態を 10 分だけ Redis に置く（`codeVerifier` は URL に出ない）。管理者のグループの人は `isAdmin` が `true`、そうでない人は `false`。2 度目のログインは、同じ行を書き直す（行は増えない）。**戻り先**: comu の中の道なら戻る。外へ飛ばす物は `/` にする。**`state`**: 1 度きり・同時でも 1 つ・知らない物・無い物・期限切れは通らない。IdP の `error=access_denied` は通らず、その `state` は使えなくなる。別のログインのコードとは組み合わせられない（PKCE）。**ブラウザの印**: 属性と期限（10 分）。通ったら消す。無い・違うなら通らない。他人が始めたログインを踏まされても、その人としてログインしない。始め直すと、前の `state` は通らない。**セッション**: Cookie の属性と 30 日。Redis に Cookie の値を置かない（鍵は SHA-256・全部 `auth:` で始まる）。使うたびに延びる。ログアウトで消える（ログインしていなくても 204）。Cookie が無い・知らない・形が違えば `null`。Redis の中身が読めない形なら、`null` を返して消す。ログインし直すと、前のセッションは消える |
| `oidc.test.ts` | `lazyRetry` は、成功を覚え、同時の分を 1 回で済ませ、失敗は覚えない。平文の `http` を許すのは、自分の機械の issuer だけ。ID トークンから、名前・メール・管理者かを決める。`groups` が配列でなければ、管理者にしない |
| `idp-down.test.ts` | IdP に届かない間のログインは `/?login=failed` へ戻し（`comu_login` は付けない）、IdP が戻れば、api を起こし直さずに、次のログインが通る。環境変数（`OIDC_ISSUER`）は、プロセスの始めにしか読まないので、`idp-down.fixture.ts` を別のプロセスで動かす |

`app.ts` を通した確かめ（ログイン → `/api/me`・ログアウト・CSRF）は `src/acceptance.test.ts`。`GET /api/users` は `src/realtime.acceptance.test.ts` が使っている。画面を通した確かめは `apps/web/e2e/`（[画面を通した試験](../../web/e2e.md)）。

## つながり

- 送り主を決める組み立て・CSRF: [api の全体](../README.md)
- `requireAdmin` など: [土台](../platform.md)
- `users` と Redis の鍵: [データ](../data.md)
- `users.changed` を画面へ運ぶ・人の在席: [realtime](realtime.md)
- 人への通話（`listUsers` を使う）: [calls](calls.md)
- 端末の送り主: [devices](devices.md)
- 作り物の IdP: [fake-oidc](../../packages/fake-oidc.md)
- 形の約束（`userPrincipalSchema`・`personSchema`・`listPeopleResponseSchema`）: [shared](../../packages/shared.md)
- 画面の側: ログインの画面・`login=failed` の出し方・ログアウトは [クライアント](../../web/client.md)、人の一覧は [両方が使う面](../../web/screens.md)
- `OIDC_*`・`PUBLIC_ORIGIN`: [環境変数](../../operations/env.md)
- 設計と訳: [開発計画](../../plan.md) の 3 章（認証）

## まだの事

- **セッションの中の利用者は、ログインした時のまま。** Authentik でグループを外しても、次のログインまで変わらない。→ [開発計画](../../plan.md) の 7 章「分かっていて、まだ直していないこと」
- **ログアウトしても、同じ利用者が別のタブで開いている WebSocket は、次に切れるまで開いたまま**（届くのは、在席と「一覧が変わった」だけ。次につなぎ直す時に、切符がもらえない）。→ 同上
- **本物の Authentik では、まだ試していない**（開発と試験は、作り物の IdP）。→ [開発計画](../../plan.md) の 3 章・8 章
- 利用者を消す道は無い（`users` の行は、増えるだけ）。IdP から人を外しても、人の一覧には残る。
- 画面を、キオスクとクライアントに分けている途中（2026-12-01 に決まり、同じ日に、画面のファイルと道を分けた）。クライアントの道は `/ui` で、ログインの画面（`Login`）も、ログインした人の画面も、`apps/web/src/client/` にある。api は、変えていない（失敗の戻り先は `/?login=failed` のまま。`returnTo` が無い時の戻り先も `/` のままで、画面の `/` が、合う側へ振り分ける）。→ [開発計画](../../plan.md) の 9 章
