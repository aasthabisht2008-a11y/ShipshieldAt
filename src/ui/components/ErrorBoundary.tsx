import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  label: string;
}

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-900"
        >
          {this.props.label} could not be displayed. Refresh the page and try again.
        </div>
      );
    }
    return this.props.children;
  }
}
