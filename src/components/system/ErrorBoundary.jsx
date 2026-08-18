import React from "react";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    if (this.props.onError) this.props.onError(error, info);
    // You can also report to Sentry here
  }
  render() {
    if (this.state.error) {
      return this.props.fallback || (
        <div style={{ padding: 16, color: "#b91c1c" }}>
          <b>Something went wrong.</b>
        </div>
      );
    }
    return this.props.children;
  }
}
