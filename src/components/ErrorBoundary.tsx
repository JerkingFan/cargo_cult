import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Ошибка в компоненте:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center min-h-screen bg-yandex-gray p-4">
          <div className="bg-white rounded-xl shadow-premium p-8 max-w-2xl w-full">
            <h1 className="text-2xl font-bold text-red-600 mb-4">Произошла ошибка</h1>
            <p className="text-yandex-text mb-4">
              Приложение столкнулось с ошибкой. Пожалуйста, обновите страницу.
            </p>
            {this.state.error && (
              <details className="mb-4">
                <summary className="cursor-pointer text-yandex-textSecondary hover:text-yandex-text mb-2">
                  Детали ошибки
                </summary>
                <pre className="bg-yandex-grayLight p-4 rounded-lg text-xs overflow-auto max-h-64">
                  {this.state.error.toString()}
                  {this.state.error.stack}
                </pre>
              </details>
            )}
            <button
              onClick={() => {
                window.location.reload();
              }}
              className="bg-yandex-blue text-white px-6 py-3 rounded-xl font-semibold hover:bg-yandex-blueHover transition-colors"
            >
              Обновить страницу
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

