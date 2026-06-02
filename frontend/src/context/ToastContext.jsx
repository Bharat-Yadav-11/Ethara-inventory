import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

const ToastContext = createContext(null);

let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (message, type = "info", timeout = 5000) => {
      const id = nextId++;
      setToasts((current) => [...current, { id, message, type }]);
      if (timeout) setTimeout(() => remove(id), timeout);
    },
    [remove]
  );

  const toast = {
    success: (msg) => push(msg, "success"),
    error: (msg) => push(msg, "error", 8000),
    info: (msg) => push(msg, "info"),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastViewport toasts={toasts} onClose={remove} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within a ToastProvider");
  return ctx;
}

const VARIANTS = {
  success: {
    Icon: CheckCircle2,
    // Deep green glow.
    wrap: "border-emerald-500/30 bg-emerald-950/80 shadow-emerald-950/40",
    icon: "text-emerald-400",
    title: "text-emerald-200",
  },
  error: {
    Icon: AlertCircle,
    // Dark crimson outline.
    wrap: "border-red-500/40 bg-red-950/80 shadow-red-950/40",
    icon: "text-red-400",
    title: "text-red-200",
  },
  info: {
    Icon: Info,
    wrap: "border-zinc-700/70 bg-zinc-900/90 shadow-black/40",
    icon: "text-indigo-400",
    title: "text-zinc-100",
  },
};

function ToastViewport({ toasts, onClose }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex flex-col items-center gap-2.5 px-4 sm:items-end sm:pr-6">
      {toasts.map((t) => {
        const v = VARIANTS[t.type] || VARIANTS.info;
        const { Icon } = v;
        return (
          <div
            key={t.id}
            role="alert"
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border p-3.5 shadow-lg backdrop-blur-sm transition-all ${v.wrap}`}
          >
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${v.icon}`} strokeWidth={2} />
            <p className={`flex-1 whitespace-pre-line text-sm leading-snug ${v.title}`}>
              {t.message}
            </p>
            <button
              onClick={() => onClose(t.id)}
              className="shrink-0 rounded-md p-0.5 text-zinc-500 transition-colors hover:text-zinc-200"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
