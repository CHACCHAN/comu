import { AnimatePresence, motion } from "motion/react";
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import { CheckIcon } from "./icons";
import { LEAVE, SPRING } from "./motion";

type Toast = { id: number; message: string };

const ToastContext = createContext<(message: string) => void>(() => {});

const SHOW_MS = 4_000;

/**
 * 終わったことを、画面の下に少しの間だけ知らせる（「保存しました」など）。ココアの丸い札に、はちみつ色の縁と印。
 * 下から跳ねて出て、印が弾み、下の縁の線が縮みきると、すっと消える。
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const show = useCallback((message: string) => {
    const id = nextId.current++;
    setToasts((current) => [...current, { id, message }]);
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), SHOW_MS);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <div
        aria-live="polite"
        // 広い画面では、左のレール（のれん）の分を除いた、中身の真ん中に出す。狭い画面では、下の縁から、帯の高さの分を空ける
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-3 p-4 pb-[calc(var(--spacing-bar)+env(safe-area-inset-bottom)+0.75rem)] md:pb-[max(2rem,env(safe-area-inset-bottom))] md:pl-[calc(var(--spacing-rail)+1rem)]"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              role="status"
              layout="position"
              initial={{ opacity: 0, y: 56, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING.bounce }}
              exit={{ opacity: 0, y: 16, scale: 0.94, transition: LEAVE }}
              className="relative flex max-w-[min(36rem,100%)] items-center gap-3.5 overflow-hidden rounded-full border-[0.12rem] border-sun bg-band py-2.5 pr-7 pl-2.5 font-display text-lg font-extrabold leading-snug text-on-band shadow-[var(--shadow-raised)] md:gap-4 md:py-3 md:pr-9 md:pl-3 md:text-xl"
            >
              {/* はちみつ色の丸に、できた印。出たあとに、1 度だけ弾む */}
              <span className="flex size-11 shrink-0 animate-hop items-center justify-center rounded-full bg-sun text-on-sun shadow-ledge-sun md:size-12 [animation-delay:220ms]">
                <CheckIcon className="size-7" />
              </span>
              {toast.message}
              {/* 消えるまでの残り。下の縁を、左へ縮む */}
              <span
                aria-hidden="true"
                style={{ animationDuration: `${SHOW_MS}ms` }}
                className="absolute inset-x-6 bottom-0 h-1 origin-left animate-countdown rounded-full bg-sun"
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext>
  );
}

export function useToast(): (message: string) => void {
  return useContext(ToastContext);
}
