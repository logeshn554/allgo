import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: ToastTone;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => undefined,
});

export function ToastHost({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      <View className="flex-1">
        {children}
        {toasts.length > 0 ? (
          <View pointerEvents="box-none" className="absolute right-4 bottom-8 left-4 gap-2">
            {toasts.map((t) => (
              <Pressable
                key={t.id}
                onPress={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                accessibilityRole="alert"
                className={`rounded-2xl border p-3.5 shadow-sm ${
                  t.tone === 'danger'
                    ? 'border-danger/40 bg-danger/10'
                    : t.tone === 'success'
                      ? 'border-success/40 bg-success/10'
                      : 'border-border bg-surface'
                }`}
              >
                <Text className="text-sm font-semibold text-foreground">{t.title}</Text>
                {t.description ? (
                  <Text className="mt-0.5 text-xs text-muted">{t.description}</Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
