import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import { CheckIcon } from "./icons";

type Toast = { id: number; message: string };

const ToastContext = createContext<(message: string) => void>(() => {});

const SHOW_MS = 4_000;

/** 終わったことを、画面の下に少しの間だけ知らせる（「保存しました」など）。 */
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
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="flex max-w-md animate-rise items-center gap-3 rounded-md bg-plate px-5 py-3.5 font-semibold text-on-plate shadow-raised"
          >
            <CheckIcon className="size-6 shrink-0 text-lamp" />
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export function useToast(): (message: string) => void {
  return useContext(ToastContext);
}
