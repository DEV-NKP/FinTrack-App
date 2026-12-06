import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
/** Names come from data-driven maps (category/account icons), so unknown names fall back safely. */
export function Icon({ name, size = 22, color }: { name: string; size?: number; color?: string }) {
  const { c } = useTheme();
  return (
    <MaterialCommunityIcons
      name={name as IconName}
      size={size}
      color={color ?? c.text}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
/** Rounded tinted square/circle behind an icon: the app's visual language for categories, accounts and features. */
export function IconBadge({
  name,
  color,
  size = 40,
  round = true,
}: {
  name: string;
  color: string;
  size?: number;
  round?: boolean;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : size * 0.3,
        backgroundColor: color + '24',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={name} size={size * 0.52} color={color} />
    </View>
  );
}
