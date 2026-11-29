import { useState } from 'react';
import { Keyboard, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { BottomSheet } from '@/components/bottom-sheet';
import { FormInput } from '@/components/form-input';
import MaterialCommunityIcons from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Radius, Type, type AppPalette } from '@/constants/theme';
import { useAppTheme } from '@/theme/theme-provider';
import { formatTimeInput } from '@/utils/input-format';

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const pad = (value: number) => String(value).padStart(2, '0');
const hours = Array.from({ length: 24 }, (_, index) => pad(index));
const minutes = Array.from({ length: 12 }, (_, index) => pad(index * 5));

/**
 * Time of day as HH:MM. The value can be typed, and the clock button opens a tap-only picker,
 * so nobody has to type a time on a phone. No native module: works in an OTA update and on the web.
 */
export function TimeField({ value, onChangeText, accessibilityLabel, editable = true, invalid = false, placeholder = 'HH:MM', style }: {
  value: string; onChangeText(value: string): void; accessibilityLabel: string; editable?: boolean; invalid?: boolean; placeholder?: string; style?: StyleProp<ViewStyle>;
}) {
  const { colors: c } = useAppTheme(), s = styles(c);
  const [open, setOpen] = useState(false);
  return <View style={[s.box, { borderColor: invalid ? c.danger : c.fieldBorder }, !editable && s.disabled, style]}>
    <FormInput accessibilityLabel={accessibilityLabel} value={value} editable={editable} onChangeText={text => onChangeText(formatTimeInput(text))}
      keyboardType="number-pad" maxLength={5} placeholder={placeholder} selectTextOnFocus style={s.input}/>
    <Pressable accessibilityRole="button" accessibilityLabel={`${accessibilityLabel}: escolher na lista`} disabled={!editable} onPress={() => { Keyboard.dismiss(); setOpen(true); }} style={s.button}>
      <MaterialCommunityIcons name="clock-outline" size={20} color={c.link}/>
    </Pressable>
    {open ? <TimePickerSheet value={value} onClose={() => setOpen(false)} onConfirm={next => { onChangeText(next); setOpen(false); }}/> : null}
  </View>;
}

/** Hour and minute grids; minutes go in steps of five, exact minutes can still be typed in the field. */
export function TimePickerSheet({ value, title = 'Escolher horário', onClose, onConfirm }: { value: string; title?: string; onClose(): void; onConfirm(value: string): void }) {
  const { colors: c } = useAppTheme(), s = styles(c);
  const valid = timePattern.test(value), now = new Date();
  const [hour, setHour] = useState(valid ? value.slice(0, 2) : pad(now.getHours()));
  const [minute, setMinute] = useState(valid ? value.slice(3) : '00');
  const options = minutes.includes(minute) ? minutes : [...minutes, minute].sort();
  const grid = (items: string[], selected: string, onSelect: (item: string) => void, label: (item: string) => string) => <View style={s.grid}>
    {items.map(item => <Pressable key={item} accessibilityRole="radio" accessibilityLabel={label(item)} aria-checked={item === selected} onPress={() => onSelect(item)} style={[s.cell, item === selected && s.cellSelected]}>
      <Text style={[s.cellText, item === selected && s.cellTextSelected]}>{item}</Text>
    </Pressable>)}
  </View>;
  return <BottomSheet visible onClose={onClose} title={title} subtitle={`${hour}:${minute}`} backdropLabel="Fechar escolha de horário"
    footer={<View style={s.footer}><Pressable accessibilityRole="button" onPress={() => onConfirm(`${hour}:${minute}`)} style={s.confirm}><Text style={s.confirmText}>Usar {hour}:{minute}</Text></Pressable></View>}>
    <Text style={s.label}>Hora</Text>
    {grid(hours, hour, setHour, item => `${item} horas`)}
    <Text style={s.label}>Minutos</Text>
    {grid(options, minute, setMinute, item => `${item} minutos`)}
  </BottomSheet>;
}

const styles = (c: AppPalette) => StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderWidth: 1, borderRadius: Radius.md, backgroundColor: c.surface, overflow: 'hidden' },
  disabled: { opacity: .6 },
  input: { flex: 1, minWidth: 0, paddingHorizontal: 12, paddingVertical: 10, textAlign: 'center', fontWeight: '700', fontVariant: ['tabular-nums'] },
  button: { width: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceSoft },
  label: { ...Type.label, color: c.textMuted, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { width: '15%', flexGrow: 1, minHeight: 44, borderRadius: Radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  cellSelected: { backgroundColor: c.primary, borderColor: c.primary },
  cellText: { ...Type.body, color: c.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
  cellTextSelected: { color: c.onPrimary, fontWeight: '800' },
  footer: { paddingHorizontal: 18, paddingBottom: 14, paddingTop: 6 },
  confirm: { minHeight: 48, borderRadius: Radius.lg, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  confirmText: { ...Type.body, color: c.onPrimary, fontWeight: '800' },
});
