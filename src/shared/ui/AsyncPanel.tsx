import { Component, Suspense, type ReactNode } from 'react'

// Key by panel identity at the call site: changing workspaces must not inherit
// a failed import, while rerendering the same panel must not retry in a loop.
export class AsyncPanel extends Component<{ loading: ReactNode; failure: ReactNode; children: ReactNode }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    const { loading, failure, children } = this.props
    return this.state.failed ? failure : <Suspense fallback={loading}>{children}</Suspense>
  }
}
