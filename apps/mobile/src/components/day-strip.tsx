import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Radius, Type, type AppPalette } from '@/constants/theme';
import { useAppTheme } from '@/theme/theme-provider';
import { daysAround, formatRelativeDay, formatShortDate, formatSpokenDate, localDate, parseLocalDate, shiftDate } from '@/utils/dates';

/**
 * Day navigator for daily records: previous/next, a tap on the title to return to today and a
 * week of day pills for direct jumps. Records are about what already happened, so it stops at today.
 */
export function DayStrip({ date, onChange }: { date: string; onChange(date: string): void }) {
  const { colors: c } = useAppTheme(), s = styles(c);
  const today = localDate(), isToday = date === today, atEnd = date >= today;
  return <View style={s.root}>
    <View style={s.row}>
      <Pressable accessibilityRole="button" accessibilityLabel="Dia anterior" onPress={() => onChange(shiftDate(date, -1))} style={s.arrow}>
        <MaterialCommunityIcons name="chevron-left" size={22} color={c.link}/>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={isToday ? `Hoje, ${formatSpokenDate(date)}` : `${formatSpokenDate(date)}. Voltar para hoje`} onPress={() => onChange(today)} style={s.center}>
        <Text style={s.title}>{formatRelativeDay(date)}</Text>
        <Text style={s.caption}>{isToday ? formatShortDate(date) : 'Voltar para hoje'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Próximo dia" aria-disabled={atEnd} disabled={atEnd} onPress={() => onChange(shiftDate(date, 1))} style={[s.arrow, atEnd && s.disabled]}>
        <MaterialCommunityIcons name="chevron-right" size={22} color={c.link}/>
      </Pressable>
    </View>
    <View style={s.week}>
      {daysAround(date, today).map(day => {
        const selected = day === date, value = parseLocalDate(day);
        return <Pressable key={day} accessibilityRole="button" accessibilityLabel={`Ver ${formatSpokenDate(day)}`} aria-pressed={selected} onPress={() => onChange(day)} style={[s.day, selected && s.daySelected]}>
          <Text style={[s.weekday, selected && s.onSelected]}>{value.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '').slice(0, 3)}</Text>
          <Text style={[s.number, selected && s.onSelected]}>{value.getDate()}</Text>
          <View style={[s.dot, day === today && { backgroundColor: selected ? c.onPrimary : c.link }]}/>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = (c: AppPalette) => StyleSheet.create({
  root: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrow: { width: 44, height: 44, borderRadius: Radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: .4 },
  center: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  title: { ...Type.bodyLarge, color: c.text, fontWeight: '800' },
  caption: { ...Type.caption, color: c.textMuted },
  // Seven days share the row; a smaller gap gives each day the widest touch area possible on 320 px screens.
  week: { flexDirection: 'row', gap: 4 },
  day: { flex: 1, minHeight: 56, paddingVertical: 6, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center', gap: 1, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  daySelected: { backgroundColor: c.primary, borderColor: c.primary },
  weekday: { ...Type.caption, color: c.textMuted, textTransform: 'capitalize' },
  number: { ...Type.body, color: c.text, fontWeight: '800' },
  onSelected: { color: c.onPrimary },
  dot: { width: 4, height: 4, borderRadius: 2 },
});
