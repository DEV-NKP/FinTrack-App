import React from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoid, KScrollView } from '@/lib/keyboard';
import { radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { T } from './primitives';

export function Sheet({
  visible,
  onClose,
  title,
  children,
  tall,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  tall?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoid style={{ justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel="Close"
          onPress={onClose}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#00000066' }}
        />
        <View
          style={{
            backgroundColor: c.surface,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            padding: space.xl,
            paddingBottom: space.xl + insets.bottom,
            maxHeight: tall ? '92%' : '80%',
            gap: space.md,
          }}
        >
          <View
            style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.border }}
          />
          {title ? <T v="title">{title}</T> : null}
          <KScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ gap: space.md, paddingBottom: space.md }}
          >
            {children}
          </KScrollView>
        </View>
      </KeyboardAvoid>
    </Modal>
  );
}
