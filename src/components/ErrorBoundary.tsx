import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(_error: unknown) {
    // Intentionally silent in production UI; local data remains stored in IndexedDB.
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-[#D8DFE8] bg-white p-6 text-center space-y-4">
            <h1 className="font-display text-xl font-bold text-[#0F172A]">Something went wrong</h1>
            <p className="text-sm text-[#475569]">
              The screen hit an unexpected error. Your saved shifts and check-ins remain safely stored on this device.
            </p>
            {this.state.message && (
              <p className="rounded-lg border border-[#D8DFE8] bg-[#F7F8FA] px-3 py-2 text-xs font-mono text-[#475569] break-words">
                {this.state.message}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={this.handleReset}
                className="rounded-lg bg-[#132B4C] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0E203A] min-h-[44px]"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg border border-[#D8DFE8] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-[#EDF0F5] min-h-[44px]"
              >
                Reload app
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
