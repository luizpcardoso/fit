import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/pressable';
import { CardShadow, Radius, Type, type AppPalette } from '@/constants/theme';
import { useAppTheme } from '@/theme/theme-provider';

type Option<T extends string> = { value: T; label: string; accessibilityLabel?: string };

/**
 * One-line choice between a few sibling views or modes. The selected segment is a raised
 * surface with link-colored text, so the state does not depend on a subtle tint.
 */
export function Segmented<T extends string>({ options, value, onChange, role = 'radio', label, disabled = false }: {
  options: readonly Option<T>[]; value: T | null; onChange(value: T): void; role?: 'radio' | 'tab'; label?: string; disabled?: boolean;
}) {
  const s = styles(useAppTheme().colors);
  return <View accessibilityRole={role === 'tab' ? 'tablist' : 'radiogroup'} accessibilityLabel={label} style={s.track}>
    {options.map(option => {
      const selected = option.value === value;
      return <Pressable key={option.value} accessibilityRole={role} accessibilityLabel={option.accessibilityLabel ?? option.label}
        {...(role === 'tab' ? { 'aria-selected': selected } : { 'aria-checked': selected })} aria-disabled={disabled} disabled={disabled}
        onPress={() => onChange(option.value)} style={[s.segment, selected && s.selected]}>
        <Text numberOfLines={1} style={[s.text, selected && s.textSelected]}>{option.label}</Text>
      </Pressable>;
    })}
  </View>;
}

const styles = (c: AppPalette) => StyleSheet.create({
  track: { flexDirection: 'row', padding: 4, gap: 4, backgroundColor: c.surfaceSoft, borderRadius: Radius.lg },
  segment: { flex: 1, minHeight: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md },
  selected: { backgroundColor: c.surface, ...CardShadow },
  text: { ...Type.label, color: c.textMuted, fontWeight: '600' },
  textSelected: { color: c.link, fontWeight: '800' },
});
