import { Component, type ReactNode } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  declare props: Readonly<Props>;
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen w-full flex flex-col items-center justify-center p-6 text-center bg-[var(--color-surface)] text-[var(--color-on-surface)]"
          dir="auto"
        >
          <div className="ui-panel p-8 max-w-md w-full flex flex-col items-center gap-4">
            <AlertTriangle size={40} className="text-[var(--color-secondary)]" />
            <h2 className="text-xl font-bold">حدث خطأ غير متوقع · Something went wrong</h2>
            <p className="text-sm text-[var(--color-on-surface-variant)]">
              يمكنك إعادة تحميل التطبيق لاستعادة الجلسة بأمان.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-2 inline-flex items-center gap-2 px-5 py-3 min-h-[44px] ui-button bg-[var(--color-primary)] text-[var(--color-surface)] font-bold text-sm hover:opacity-90 transition-opacity"
            >
              <RefreshCw size={16} />
              <span>إعادة تشغيل · Reload</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
