import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { HealthKind, HealthToday, HealthTodayItem } from '@fit/contracts';
import { BottomSheet } from './bottom-sheet';
import { DoseRow, useDoseActions } from './health-dose-rows';
import { HealthIllustration } from './health-illustration';
import { HealthOccasionalSection } from './health-occasional-section';
import { Pressable } from './pressable';
import { Segmented } from './segmented';
import { Radius, Type, type AppPalette } from '@/constants/theme';
import { useAppTheme } from '@/theme/theme-provider';
import { healthDose, isHealthIntakeLate } from '@/utils/health';

type Props = { kind: HealthKind; daily: HealthToday | null; date: string; now: Date; loading: boolean; error: string; onlyItemId?: string; initialSection?: 'routine' | 'occasional'; onClose(): void; onUpdated(): Promise<boolean>; onManage?(): void };

const sections: readonly { value: 'routine' | 'occasional'; label: string }[] = [{ value: 'routine', label: 'Rotina' }, { value: 'occasional', label: 'Eventuais' }];

export function HealthTodayModal({ kind, daily, date, now, loading, error, onlyItemId, initialSection = 'routine', onClose, onUpdated, onManage }: Props) {
  const { colors: c } = useAppTheme(); const s = createStyles(c);
  const [section, setSection] = useState<'routine' | 'occasional'>(initialSection);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const doses = useDoseActions({ kind, date, daily, onUpdated });
  const medication = kind === 'medication';
  const title = medication ? 'Medicamentos' : 'Suplementos';
  const groups = useMemo(() => {
    const result = new Map<string, HealthTodayItem[]>();
    for (const entry of daily?.items ?? []) {
      if (onlyItemId && entry.item.id !== onlyItemId) continue;
      result.set(entry.item.id, [...(result.get(entry.item.id) ?? []), entry]);
    }
    return [...result.values()].map(items => items.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99')));
  }, [daily, onlyItemId]);
  const blocked = Boolean(error);
  return <BottomSheet visible form onClose={onClose} title={`${title} de hoje`} subtitle={daily ? `${daily.consumed}/${daily.total} tomadas registradas` : 'Sua rotina diária'} backdropLabel="Fechar registro diário">
    <Segmented<'routine' | 'occasional'> options={sections} value={section} onChange={setSection}/>
    {section === 'routine' ? <>
      {loading && !daily ? <ActivityIndicator color={c.link}/> : null}
      {error || doses.error ? <View accessibilityRole="alert" style={s.errorBox}>
        <Text style={s.errorText}>{doses.error || error}</Text>
        <Pressable accessibilityRole="button" onPress={() => { doses.clearError(); void onUpdated(); }} style={s.retry}><Text style={s.link}>Tentar novamente</Text></Pressable>
      </View> : null}
      {!loading && !error && !groups.length ? <View style={s.card}>
        <Text style={s.heading}>Nenhuma tomada programada</Text>
        <Text style={s.muted}>Cadastre ou reative um {medication ? 'medicamento' : 'suplemento'} para acompanhar o dia.</Text>
      </View> : null}
      {groups.map(entries => {
        const item = entries[0].item;
        // Doses dismissed for the day are out of the count and of "marcar tudo".
        const counted = entries.filter(entry => !entry.dismissedAt || doses.isTaken(entry));
        const pending = counted.filter(entry => !doses.isTaken(entry));
        return <View key={item.id} style={s.card}>
          <View style={s.groupHeader}>
            <HealthIllustration item={item} kind={kind}/>
            <View style={s.flex}><Text style={s.heading}>{item.name}</Text><Text style={s.muted}>{healthDose(item)}</Text></View>
            <Text style={s.count}>{counted.length - pending.length}/{counted.length}</Text>
          </View>
          {entries.map(entry => <DoseRow key={entry.slot} entry={entry} taken={doses.isTaken(entry)} late={isHealthIntakeLate(entry, date, now)} busy={doses.isBusy(entry)} disabled={blocked}
            onToggle={() => { setConfirmId(null); void doses.setTaken([entry], !doses.isTaken(entry)); }} onDismiss={dismissed => void doses.setDismissed(entry, dismissed)}/>)}
          {pending.length > 1 ? confirmId === item.id ? <View style={s.confirm}>
            <Text style={s.muted}>Registrar as {pending.length} tomadas pendentes de {item.name}, incluindo horários futuros? Confirme somente o que já tomou.</Text>
            <Pressable accessibilityRole="button" disabled={blocked} style={s.primary} onPress={() => { setConfirmId(null); void doses.setTaken(pending, true); }}><Text style={s.primaryText}>Sim, registrar todas</Text></Pressable>
            <Pressable accessibilityRole="button" style={s.secondary} onPress={() => setConfirmId(null)}><Text style={s.link}>Cancelar</Text></Pressable>
          </View> : <Pressable accessibilityRole="button" disabled={blocked} style={s.secondary} onPress={() => setConfirmId(item.id)}><Text style={s.link}>Marcar tudo como tomado</Text></Pressable>
            : !pending.length && counted.length ? <Text style={s.complete}>Tudo registrado hoje ✓</Text> : null}
        </View>;
      })}
    </> : <HealthOccasionalSection key={`${kind}:${date}`} kind={kind} date={date} onlyItemId={onlyItemId} onUpdated={onUpdated}/>}
    {onManage ? <Pressable accessibilityRole="button" style={s.secondary} onPress={onManage}><Text style={s.link}>Gerenciar cadastros e horários</Text></Pressable> : null}
  </BottomSheet>;
}

const createStyles = (c: AppPalette) => StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  heading: { ...Type.bodyLarge, fontWeight: '800', color: c.text },
  muted: { ...Type.caption, color: c.textMuted },
  link: { ...Type.label, color: c.link, fontWeight: '700', textAlign: 'center' },
  card: { backgroundColor: c.background, borderRadius: Radius.xl, padding: 12, gap: 8 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  count: { ...Type.body, color: c.link, fontWeight: '800' },
  primary: { minHeight: 48, backgroundColor: c.primary, paddingHorizontal: 14, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  primaryText: { ...Type.body, color: c.onPrimary, fontWeight: '800', textAlign: 'center' },
  secondary: { minHeight: 44, paddingHorizontal: 14, backgroundColor: c.surfaceSoft, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  complete: { ...Type.caption, color: c.success, textAlign: 'center', fontWeight: '700' },
  confirm: { gap: 8 },
  retry: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  errorBox: { backgroundColor: c.dangerSoft, borderRadius: Radius.md, padding: 14, gap: 6 },
  errorText: { ...Type.label, color: c.danger },
});
