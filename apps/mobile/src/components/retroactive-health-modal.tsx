import { BottomSheet } from './bottom-sheet';
import MaterialCommunityIcons from './icon';
import { Pressable } from './pressable';
import { HealthOccasionalSection } from './health-occasional-section';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Radius, Type } from '@/constants/theme';
import { FormInput } from './form-input';
import { useAuth } from '@/auth/auth-context';
import { useAppTheme } from '@/theme/theme-provider';
import { dateInputToIso, formatDateInput, isoDateToInput } from '@/utils/date-input';
import { formatRelativeDay, formatSpokenDate, localDate, shiftDate } from '@/utils/dates';
import type { HealthKind } from '@fit/contracts';
type Row = { id: string; slot: number; name: string; time: string | null; done: boolean };
export function RetroactiveHealthModal({ kind, onClose, onUpdated }: { kind: HealthKind | 'injectable'; onClose(): void; onUpdated(): Promise<unknown> }) {
  const { api } = useAuth(); const { colors: c } = useAppTheme();
  const initialDate = shiftDate(localDate(), -1);
  const [input, setInput] = useState(isoDateToInput(initialDate));
  const [date, setDate] = useState(initialDate), [rows, setRows] = useState<Row[]>([]), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [otherDate, setOtherDate] = useState(false);
  const live = useRef(true), version = useRef(0), writing = useRef(false);
  useEffect(() => { live.current = true; version.current++; return () => { live.current = false; }; }, []);
  const load = useCallback(async (target: string) => {
    const revision = ++version.current;
    setLoading(true); setError(''); setRows([]); setDate(target);
    try {
      let result: Row[];
      if (kind === 'injectable') {
        const daily = await api.getInjectablesToday(target);
        result = daily.items.map(entry => ({ id: entry.injectable.id, slot: 0, name: entry.injectable.name, time: null, done: Boolean(entry.application) }));
      } else {
        const daily = await api.getHealthToday(kind, target);
        result = daily.items.map(entry => ({ id: entry.item.id, slot: entry.slot, name: entry.item.name, time: entry.time, done: Boolean(entry.consumedAt) }));
      }
      if (live.current && version.current === revision) setRows(result);
    } catch { if (live.current && version.current === revision) setError('Não foi possível consultar esta data. Tente novamente.'); }
    finally { if (live.current && version.current === revision) setLoading(false); }
  }, [api, kind]);
  useEffect(() => { const timer = setTimeout(() => { void load(initialDate); }, 0); return () => clearTimeout(timer); }, [load, initialDate]);
  const consult = () => {
    const selected = dateInputToIso(input);
    if (!selected || selected >= localDate()) { setError('Escolha uma data válida anterior a hoje.'); return; }
    setMessage(''); void load(selected);
  };
  const register = async (row: Row) => {
    if (writing.current || row.done || loading || input !== isoDateToInput(date)) return;
    writing.current = true; setBusy(true); setError(''); setMessage('');
    try {
      if (kind === 'injectable') await api.setInjectableApplication(row.id, date, true);
      else await api.setHealthIntake(kind, row.id, date, row.slot, true);
      if (!live.current) return;
      setMessage('Registrado na data escolhida.');
      await load(date); await onUpdated().catch(() => {});
    } catch { if (live.current) setError('Não foi possível registrar. Atualize a consulta e tente novamente.'); }
    finally { writing.current = false; if (live.current) setBusy(false); }
  };
  const changed = input !== isoDateToInput(date);
  const today = localDate();
  const recent = Array.from({ length: 7 }, (_, index) => shiftDate(today, -(index + 1)));
  const pick = (target: string) => { setInput(isoDateToInput(target)); setOtherDate(false); setError(''); setMessage(''); void load(target); };
  return <BottomSheet visible form onClose={() => { if (!busy) onClose(); }} title="Registrar em data anterior" subtitle="Para o que aconteceu e ficou sem marcar" backdropLabel="Fechar registro em data anterior">
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel="Data do registro" contentContainerStyle={{ gap: 8 }}>
      {recent.map(day => <Pressable key={day} accessibilityRole="radio" accessibilityLabel={formatSpokenDate(day)} aria-checked={!otherDate && day === date} disabled={busy} onPress={() => pick(day)} style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: Radius.lg, borderWidth: 1, borderColor: !otherDate && day === date ? c.primary : c.border, backgroundColor: !otherDate && day === date ? c.primary : c.surface }}>
        <Text style={{ ...Type.label, fontWeight: '700', color: !otherDate && day === date ? c.onPrimary : c.text }}>{formatRelativeDay(day)}</Text>
      </Pressable>)}
      <Pressable accessibilityRole="radio" aria-checked={otherDate} disabled={busy} onPress={() => setOtherDate(true)} style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: Radius.lg, borderWidth: 1, borderColor: otherDate ? c.primary : c.border, backgroundColor: otherDate ? c.primarySoft : c.surface }}>
        <Text style={{ ...Type.label, fontWeight: '700', color: c.text }}>Outra data</Text>
      </Pressable>
    </ScrollView>
    {otherDate ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <FormInput accessibilityLabel="Data do check anterior" value={input} editable={!busy} onChangeText={value => { setInput(formatDateInput(value)); setError(''); setMessage(''); }} keyboardType="number-pad" maxLength={10} placeholder="DD/MM/AAAA" style={{ flex: 1, borderWidth: 1, borderRadius: Radius.md, padding: 12 }}/>
      <Pressable accessibilityRole="button" disabled={busy || loading} onPress={consult} style={{ minHeight: 48, paddingHorizontal: 16, justifyContent: 'center', borderRadius: Radius.md, backgroundColor: c.surfaceSoft }}><Text style={{ ...Type.label, color: c.link, fontWeight: '800' }}>Consultar data</Text></Pressable>
    </View> : null}
    {changed ? <Text style={{ ...Type.caption, color: c.textMuted }}>Consulte a nova data antes de registrar.</Text> : null}
    {error ? <Text accessibilityRole="alert" style={{ ...Type.label, color: c.danger }}>{error}</Text> : null}
    {message ? <Text accessibilityLiveRegion="polite" style={{ ...Type.label, color: c.success }}>{message}</Text> : null}
    {loading ? <ActivityIndicator color={c.link}/> : null}
    {!loading && !error && !changed && !rows.length ? <Text style={{ ...Type.label, color: c.textMuted }}>Nada previsto nesta data pela programação atual.</Text> : null}
    {!changed && rows.map(row => <Pressable key={`${row.id}:${row.slot}`} accessibilityRole="button" accessibilityLabel={row.done ? `${row.name}, já registrado` : `Confirmar ${row.name} em ${formatSpokenDate(date)}`} disabled={busy || loading || row.done || Boolean(error)} onPress={() => void register(row)} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.lg, backgroundColor: row.done ? c.primarySoft : c.surfaceSoft }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: row.done ? c.accent : c.fieldBorder, backgroundColor: row.done ? c.accent : c.surface, alignItems: 'center', justifyContent: 'center' }}>{row.done ? <MaterialCommunityIcons name="check-bold" size={16} color={c.onPrimary}/> : null}</View>
      <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ ...Type.body, color: c.text, fontWeight: '700' }}>{row.name}</Text><Text style={{ ...Type.caption, color: c.textMuted }}>{row.time ?? (kind === 'injectable' ? 'Aplicação prevista' : `Tomada ${row.slot + 1}`)} · {row.done ? 'já registrado' : 'toque para confirmar'}</Text></View>
    </Pressable>)}
    {!changed && !loading && kind !== 'injectable' ? <HealthOccasionalSection key={`${kind}:${date}`} kind={kind} date={date} allowPast onUpdated={onUpdated} onBusyChange={setBusy}/> : null}
    <Text style={{ ...Type.caption, color: c.textMuted }}>A lista usa os cadastros e a programação atuais. Serve para marcar o que já aconteceu; não orienta tomar ou aplicar doses esquecidas.</Text>
  </BottomSheet>;
}
