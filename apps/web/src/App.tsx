import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AlertProvider } from "./alerts/AlertProvider";
import { CallProvider } from "./calls/CallProvider";
import { createQueryClient, useMe } from "./queries";
import { RealtimeProvider } from "./realtime/RealtimeProvider";
import { Pair } from "./screens/Pair";
import { Starting, Unreachable } from "./screens/Status";
import { TabletHome } from "./screens/TabletHome";
import { UserHome } from "./screens/UserHome";
import { Welcome } from "./screens/Welcome";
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
                    <Route path="/" element={<Home />} />
                    <Route path="/pair" element={<Pair />} />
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

/** 送り主によって、最初の画面を出し分ける。 */
function Home() {
  const me = useMe();
  // 1 度分かった送り主は、確かめ直しに失敗しても（一時的に届かなくても）そのまま使う
  if (me.data === undefined) {
    if (me.isPending) return <Starting />;
    return <Unreachable error={me.error} onRetry={() => me.refetch()} />;
  }
  if (me.data === null) {
    // タブレットのアプリは、部屋に置く端末にしかならない。人のログインは出さず、登録の番号から始める
    return isTabletApp ? <Navigate to="/pair" replace /> : <Welcome />;
  }
  return me.data.kind === "user" ? <UserHome user={me.data} /> : <TabletHome device={me.data} />;
}
