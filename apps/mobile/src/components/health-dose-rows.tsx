import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { HealthKind, HealthToday, HealthTodayItem } from '@fit/contracts';
import { useAuth } from '@/auth/auth-context';
import MaterialCommunityIcons from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Radius, Type, type AppPalette } from '@/constants/theme';
import { useAppTheme } from '@/theme/theme-provider';
import { tapFeedback } from '@/utils/haptics';
import { healthDose, localDay } from '@/utils/health';

const keyOf = (entry: HealthTodayItem) => `${entry.item.id}:${entry.slot}`;

/**
 * Marks, unmarks and dismisses the day's doses. The checkbox answers at once: the new state is shown
 * while the request runs and the server's answer replaces it afterwards, or reverts it on failure.
 */
export function useDoseActions({ kind, date, daily, onUpdated }: { kind: HealthKind; date: string; daily: HealthToday | null; onUpdated(): Promise<unknown> }) {
  const { api } = useAuth();
  const [optimistic, setOptimistic] = useState<Record<string, boolean>>({});
  const [dismissing, setDismissing] = useState<string[]>([]);
  const [error, setError] = useState('');
  const running = useRef(new Set<string>());
  const begin = (entries: HealthTodayItem[]) => {
    if (!daily || daily.date !== date) return null;
    if (localDay() !== date) { setError('O dia mudou. Aguarde a atualização da rotina antes de registrar.'); return null; }
    const targets = entries.filter(entry => !running.current.has(keyOf(entry)));
    if (!targets.length) return null;
    targets.forEach(entry => running.current.add(keyOf(entry)));
    setError('');
    return targets;
  };
  const finish = async (targets: HealthTodayItem[], failed: boolean, message: string) => {
    await onUpdated().catch(() => {});
    targets.forEach(entry => running.current.delete(keyOf(entry)));
    const keys = targets.map(keyOf);
    setOptimistic(current => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key))));
    setDismissing(current => current.filter(key => !keys.includes(key)));
    if (failed) setError(message);
  };
  const setTaken = useCallback(async (entries: HealthTodayItem[], taken: boolean) => {
    const targets = begin(entries);
    if (!targets) return;
    tapFeedback();
    setOptimistic(current => ({ ...current, ...Object.fromEntries(targets.map(entry => [keyOf(entry), taken])) }));
    const results = await Promise.allSettled(targets.map(entry => api.setHealthIntake(kind, entry.item.id, date, entry.slot, taken)));
    await finish(targets, results.some(result => result.status === 'rejected'), 'Não foi possível confirmar todas as alterações. Confira as marcações e tente novamente.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, kind, date, daily, onUpdated]);
  const setDismissed = useCallback(async (entry: HealthTodayItem, dismissed: boolean) => {
    const targets = begin([entry]);
    if (!targets) return;
    setDismissing(current => [...current, keyOf(entry)]);
    let failed = false;
    try { await api.setHealthDismissal(kind, entry.item.id, date, entry.slot, dismissed); } catch { failed = true; }
    await finish(targets, failed, dismissed ? 'Não foi possível dispensar a dose. Tente novamente.' : 'Não foi possível desfazer a dispensa. Tente novamente.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, kind, date, daily, onUpdated]);
  return {
    error, clearError: () => setError(''),
    isTaken: (entry: HealthTodayItem) => optimistic[keyOf(entry)] ?? Boolean(entry.consumedAt),
    isBusy: (entry: HealthTodayItem) => dismissing.includes(keyOf(entry)),
    setTaken, setDismissed,
  };
}

/** One scheduled dose: a checkbox that fills the row, plus "dispensar hoje" while it is pending. */
export function DoseRow({ entry, taken, late, busy = false, disabled = false, showItem = false, onToggle, onDismiss }: {
  entry: HealthTodayItem; taken: boolean; late: boolean; busy?: boolean; disabled?: boolean;
  /** Agenda rows name the item; rows grouped under the item's card only show the time. */
  showItem?: boolean; onToggle(): void; onDismiss?(dismissed: boolean): void;
}) {
  const { colors: c } = useAppTheme(), s = styles(c);
  const dismissed = Boolean(entry.dismissedAt) && !taken;
  const when = entry.time ?? `Tomada ${entry.slot + 1}`;
  const status = taken ? 'Tomado · toque para desfazer' : dismissed ? 'Dispensada hoje' : late ? 'Horário passou' : showItem ? healthDose(entry.item) : 'Marcar como tomado';
  return <View style={[s.row, taken && s.rowDone, late && !taken && s.rowLate, dismissed && s.rowDismissed]}>
    <Pressable accessibilityRole="checkbox" accessibilityLabel={`${entry.item.name}, ${entry.time ?? `tomada ${entry.slot + 1}`}`} aria-checked={taken} aria-disabled={disabled} disabled={disabled} onPress={onToggle} style={s.main}>
      <View style={[s.check, taken && s.checked]}>{taken ? <MaterialCommunityIcons name="check-bold" size={16} color={c.onPrimary}/> : null}</View>
      <View style={s.text}>
        <Text numberOfLines={1} style={s.title}>{showItem ? `${when} · ${entry.item.name}` : when}</Text>
        <Text numberOfLines={1} style={[s.caption, late && !taken && { color: c.warning }]}>{status}</Text>
      </View>
    </Pressable>
    {busy ? <View style={s.action}><ActivityIndicator color={c.link}/></View>
      : dismissed && onDismiss ? <Pressable accessibilityRole="button" accessibilityLabel={`Desfazer dispensa de ${entry.item.name}`} disabled={disabled} onPress={() => onDismiss(false)} style={s.action}><Text style={s.link}>Desfazer</Text></Pressable>
      : !taken && onDismiss ? <Pressable accessibilityRole="button" accessibilityLabel={`Dispensar ${entry.item.name} hoje${entry.time ? `, ${entry.time}` : ''}`} disabled={disabled} onPress={() => onDismiss(true)} style={s.action}><MaterialCommunityIcons name="calendar-remove-outline" size={20} color={c.textMuted}/></Pressable>
      : null}
  </View>;
}

const styles = (c: AppPalette) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderRadius: Radius.lg, backgroundColor: c.surfaceSoft },
  rowDone: { backgroundColor: c.primarySoft },
  rowLate: { backgroundColor: c.warningSoft },
  rowDismissed: { opacity: .75 },
  main: { flex: 1, minWidth: 0, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: c.fieldBorder, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  checked: { backgroundColor: c.accent, borderColor: c.accent },
  text: { flex: 1, minWidth: 0 },
  title: { ...Type.body, color: c.text, fontWeight: '700' },
  caption: { ...Type.caption, color: c.textMuted },
  action: { minWidth: 48, minHeight: 56, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  link: { ...Type.label, color: c.link, fontWeight: '700' },
});
