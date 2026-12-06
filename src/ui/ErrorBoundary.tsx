import React from 'react';
import { View } from 'react-native';
import { palette } from '@/theme/tokens';
import { Logo } from './Logo';
import { Button, T } from './primitives';

/** Last line of defence: a crash in one screen shows a calm recovery page instead of a blank app. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    /* nothing is sent anywhere; the app keeps your data in your Sheet */
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: palette.dark.bg,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          gap: 16,
        }}
      >
        <Logo size={80} />
        <T v="title" color="#EAF0FF">
          Something went wrong
        </T>
        <T color="#8FA0C4" style={{ textAlign: 'center' }}>
          Your data is safe in your Google Sheet. Tap below to try again.
        </T>
        <Button title="Try again" onPress={() => this.setState({ failed: false })} />
      </View>
    );
  }
}
