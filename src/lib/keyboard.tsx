import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  RefreshControlProps,
  ScrollView,
  StyleProp,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';

/**
 * Keyboard handling that works on every Android/iOS version (including Android 15+ edge-to-edge, where the OS no longer
 * resizes the window). Instead of guessing the window mode we MEASURE how far the keyboard covers our container and pad
 * exactly that much, so the focused field is never hidden and there is never a double gap.
 */
const SHOW = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
const HIDE = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

const focusListeners = new Set<() => void>();
/** Call from any input's onFocus so scroll views can bring it into view even when the keyboard is already open. */
export const notifyInputFocus = (): void => focusListeners.forEach((f) => f());

export function useKeyboardVisible(): boolean {
  const [v, setV] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener(SHOW, () => setV(true));
    const b = Keyboard.addListener(HIDE, () => setV(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return v;
}

/** Fills its parent; pads its bottom by however much the keyboard overlaps it. */
export function KeyboardAvoid({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const top = useRef<number | null>(null);
  const [pad, setPad] = useState(0);
  const recalc = useCallback(() => {
    if (top.current == null) {
      setPad(0);
      return;
    }
    ref.current?.measureInWindow((_x, y, _w, h) => {
      if (top.current == null) return;
      const next = Math.max(0, Math.round(y + h - top.current));
      setPad((p) => (Math.abs(p - next) > 1 ? next : p));
    });
  }, []);
  useEffect(() => {
    const a = Keyboard.addListener(SHOW, (e) => {
      top.current = e.endCoordinates.screenY;
      setTimeout(recalc, 30);
    });
    const b = Keyboard.addListener(HIDE, () => {
      top.current = null;
      setPad(0);
    });
    const c =
      Platform.OS === 'ios'
        ? Keyboard.addListener('keyboardWillChangeFrame', (e) => {
            if (top.current != null) {
              top.current = e.endCoordinates.screenY;
              recalc();
            }
          })
        : null;
    return () => {
      a.remove();
      b.remove();
      c?.remove();
    };
  }, [recalc]);
  // If the OS itself resized the window, our container moved: re-measure so we never pad twice.
  return (
    <View ref={ref} collapsable={false} onLayout={recalc} style={[{ flex: 1, paddingBottom: pad }, style]}>
      {children}
    </View>
  );
}

/** ScrollView that scrolls the focused input into the visible area when the keyboard opens or focus moves. */
export function KScrollView({
  children,
  contentContainerStyle,
  refreshControl,
  style,
}: {
  children: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  style?: StyleProp<ViewStyle>;
}) {
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const y = useRef(0);
  const h = useRef(0);
  const reveal = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput?.();
    const inner = ref.current?.getInnerViewRef?.();
    if (!input || !inner) return;
    input.measureLayout(
      inner,
      (_x, iy, _w, ih) => {
        const margin = 24;
        const bottom = y.current + h.current;
        if (iy < y.current + margin) ref.current?.scrollTo({ y: Math.max(0, iy - 80), animated: true });
        else if (iy + ih + margin > bottom)
          ref.current?.scrollTo({ y: Math.max(0, iy + ih + margin * 3 - h.current), animated: true });
      },
      () => undefined,
    );
  }, []);
  useEffect(() => {
    const t = () => {
      setTimeout(reveal, 120);
    };
    focusListeners.add(t);
    const k = Keyboard.addListener(SHOW, () => setTimeout(reveal, 160));
    return () => {
      focusListeners.delete(t);
      k.remove();
    };
  }, [reveal]);
  return (
    <ScrollView
      ref={ref}
      style={style}
      contentContainerStyle={contentContainerStyle}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      scrollEventThrottle={32}
      onScroll={(e) => {
        y.current = e.nativeEvent.contentOffset.y;
      }}
      onLayout={(e) => {
        h.current = e.nativeEvent.layout.height;
      }}
      refreshControl={refreshControl}
    >
      {children}
    </ScrollView>
  );
}
