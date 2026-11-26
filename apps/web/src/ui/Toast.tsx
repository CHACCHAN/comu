import { AnimatePresence, motion } from "motion/react";
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import { CheckIcon } from "./icons";
import { LEAVE, SPRING } from "./motion";

type Toast = { id: number; message: string };

const ToastContext = createContext<(message: string) => void>(() => {});

const SHOW_MS = 4_000;

/**
 * 終わったことを、画面の下（下の帯のすぐ上）に少しの間だけ知らせる（「保存しました」など）。
 * 跳ねて出て、印が弾み、下の縁の線が縮みきると、すっと消える。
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
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 p-4 pb-[calc(var(--spacing-bar)+env(safe-area-inset-bottom)+0.75rem)]"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              role="status"
              layout="position"
              initial={{ opacity: 0, y: 28, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING.bounce }}
              exit={{ opacity: 0, scale: 0.94, transition: LEAVE }}
              className="relative flex max-w-md items-center gap-3 overflow-hidden rounded-lg bg-navy py-3 pr-6 pl-3.5 font-display font-extrabold text-on-navy shadow-raised"
            >
              {/* 黄の丸に、できた印。出たあとに、1 度だけ弾む */}
              <span className="flex size-9 shrink-0 animate-hop items-center justify-center rounded-full bg-sun text-on-sun [animation-delay:220ms]">
                <CheckIcon className="size-6" />
              </span>
              {toast.message}
              {/* 消えるまでの残り。下の縁を、左へ縮む */}
              <span
                aria-hidden="true"
                style={{ animationDuration: `${SHOW_MS}ms` }}
                className="absolute inset-x-0 bottom-0 h-1 origin-left animate-countdown bg-sun"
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
