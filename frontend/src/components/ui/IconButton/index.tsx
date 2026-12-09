import { Pressable } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { Icon } from '../Icon';
import { Text } from '../Text';

import type { IconButtonProps } from './types';

export function IconButton({ icon, label, onPress, elevated, active, size = 'md', testID, accessibilityLabel }: IconButtonProps) {
  const { c, size: sz } = useTheme();
  const d = size === 'sm' ? 44 : sz.iconBtn;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        {
          width: d,
          height: d,
          borderRadius: d / 2,
          backgroundColor: active ? c.brandTint : elevated ? c.glassMap : c.surface,
          borderWidth: elevated ? 1 : 0,
          borderColor: active ? c.brandLine : c.glassBorder,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.8 : 1,
        },
        elevated ? { boxShadow: '0 4px 14px rgba(14,26,22,0.25)' } : null,
      ]}
    >
      {label ? (
        <Text variant="label" weight={700} tone={active ? 'brand' : 'ink'}>
          {label}
        </Text>
      ) : (
        <Icon name={icon} size={22} color={active ? c.brand : c.ink} />
      )}
    </Pressable>
  );
}

export type { IconButtonProps } from './types';
