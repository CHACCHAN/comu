import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AlertProvider } from "./alerts/AlertProvider";
import { CallProvider } from "./calls/CallProvider";
import { ClientSide } from "./client/ClientSide";
import { Starting, Unreachable } from "./entry/Status";
import { KioskSide } from "./kiosk/KioskSide";
import { createQueryClient, useMe } from "./queries";
import { RealtimeProvider } from "./realtime/RealtimeProvider";
import { isTabletApp } from "./tablet-app";
import { MotionRoot } from "./ui/motion";
import { ToastProvider } from "./ui/Toast";

const queryClient = createQueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionRoot>
        <RealtimeProvider>
          <ToastProvider>
            <CallProvider>
              <AlertProvider>
                <BrowserRouter>
                  <Routes>
                    <Route path="/" element={<Dispatch />} />
                    <Route path="/kiosk" element={<KioskSide />} />
                    <Route path="/ui" element={<ClientSide />} />
                    {/* 前の道。タブレットの登録は、キオスクの中に入った */}
                    <Route path="/pair" element={<Navigate to="/kiosk" replace />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </BrowserRouter>
              </AlertProvider>
            </CallProvider>
          </ToastProvider>
        </RealtimeProvider>
      </MotionRoot>
    </QueryClientProvider>
  );
}

/**
 * 画面の側は、道で分ける（幅では分けない）。
 *   `/kiosk` … キオスク（`kiosk/`。壁のタブレット。登録の番号も、ここ）
 *   `/ui`    … クライアント（`client/`。スマホ・パソコン。ログインと管理も、ここ）
 *   `/`      … 振り分けるだけ。タブレット（アプリ・端末トークンで来た）は `/kiosk`、ほかは `/ui`
 * 道が決めるのは「どの画面を出すか」だけ。何をしてよいかは、api が送り主で決める。
 * 両方が使う面（ホーム・部屋・人）は `screens/`、部品は `ui/`。
 */
function Dispatch() {
  const me = useMe();
  const location = useLocation();
  // タブレットのアプリは、送り主を確かめる前から、行き先が決まっている
  if (!isTabletApp && me.data === undefined) {
    if (me.isPending) return <Starting />;
    return <Unreachable error={me.error} onRetry={() => me.refetch()} />;
  }
  const pathname = isTabletApp || me.data?.kind === "device" ? "/kiosk" : "/ui";
  // `?login=failed` などは、持って行く
  return <Navigate to={{ pathname, search: location.search, hash: location.hash }} replace />;
}
