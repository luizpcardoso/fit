import { useState } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { mealCategories, mealCategoryLabel, mealCategoryTime, type MealCategory } from '@fit/contracts';
import { BottomSheet } from './bottom-sheet';
import { FormInput } from './form-input';
import MaterialCommunityIcons from './icon';
import { Pressable } from './pressable';
import { TimeField } from './time-field';
import { useAppTheme } from '@/theme/theme-provider';
import { Radius, Type } from '@/constants/theme';
import { showToast } from './app-dialog';
import { useMealCategoryTimes } from '@/hooks/use-user-preferences';
import { isoDateToInput } from '@/utils/date-input';
import { formatRelativeDay, localDate, shiftDate } from '@/utils/dates';
import { mealClock, stepMealTime } from '@/utils/meal-time';
import type { useMealWhen } from '@/hooks/use-meal-when';

/** The category label names the meal until the person writes their own name. */
export function nameForCategory(current: string, previous: MealCategory | null, next: MealCategory | null) {
  const trimmed = current.trim();
  return !trimmed || trimmed === mealCategoryLabel(previous) ? mealCategoryLabel(next) ?? '' : current;
}

/** One row of chips: choosing suggests the name and the time; tapping the selected chip clears it. */
export function MealCategoryPicker({ value, disabled, onChange }: { value: MealCategory | null; disabled: boolean; onChange(value: MealCategory | null, suggestedTime: string | null): void }) {
  const { colors: c } = useAppTheme();
  const { timeFor } = useMealCategoryTimes();
  const [customizing, setCustomizing] = useState(false);
  return <View style={s.section}>
    <View style={s.row}>
      <Text style={[s.label, s.flex, { color: c.text }]}>Categoria <Text style={[s.caption, { color: c.textMuted, fontWeight: '400' }]}>· opcional</Text></Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Personalizar horários das categorias" disabled={disabled} onPress={() => { Keyboard.dismiss(); setCustomizing(true); }} style={s.smallAction}><Text style={[s.caption, { color: c.link, fontWeight: '700' }]}>Personalizar horários</Text></Pressable>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityRole="radiogroup" accessibilityLabel="Categoria da refeição" contentContainerStyle={s.categories}>
      {mealCategories.map(item => {
        const selected = value === item.id;
        return <Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={item.label} aria-checked={selected} disabled={disabled} onPress={() => { Keyboard.dismiss(); if (selected) onChange(null, null); else onChange(item.id, timeFor(item.id)); }} style={[s.category, { borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primary : c.surface }]}>
          <Text style={[s.categoryLabel, { color: selected ? c.onPrimary : c.text }]}>{item.label}</Text>
          <Text style={[s.caption, { color: selected ? c.onPrimary : c.textMuted }]}>{timeFor(item.id)}</Text>
        </Pressable>;
      })}
    </ScrollView>
    {customizing ? <MealCategoryTimesSheet onClose={() => setCustomizing(false)}/> : null}
  </View>;
}

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Edits the account's default time per category; empty fields use the product default. */
function MealCategoryTimesSheet({ onClose }: { onClose(): void }) {
  const { colors: c } = useAppTheme();
  const { custom, save } = useMealCategoryTimes();
  const [times, setTimes] = useState<Partial<Record<MealCategory, string>>>(custom);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const invalid = mealCategories.filter(item => times[item.id] && !timePattern.test(times[item.id]!));
  const submit = async () => {
    if (busy) return;
    if (invalid.length) { setError(`Use o formato HH:MM em: ${invalid.map(item => item.label).join(', ')}.`); return; }
    const next = Object.fromEntries(mealCategories.flatMap(item => times[item.id] && times[item.id] !== mealCategoryTime(item.id) ? [[item.id, times[item.id]!]] : [])) as Partial<Record<MealCategory, string>>;
    setBusy(true); setError('');
    try { await save(next); showToast('Horários das refeições salvos.'); onClose(); }
    catch { setError('Não foi possível salvar. Verifique a conexão e tente novamente.'); }
    finally { setBusy(false); }
  };
  return <BottomSheet visible form onClose={() => { if (!busy) onClose(); }} title="Horários das refeições" subtitle="Sugeridos ao escolher a categoria, no app e na web" backdropLabel="Fechar horários das refeições"
    footer={<View style={s.sheetFooter}>
      {error ? <Text accessibilityRole="alert" style={[s.caption, { color: c.danger }]}>{error}</Text> : null}
      <View style={s.row}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setError(''); setTimes({}); }} style={[s.sheetButton, s.flex, { backgroundColor: c.surfaceSoft }]}><Text style={[s.label, { color: c.text }]}>Restaurar padrões</Text></Pressable>
        <Pressable accessibilityRole="button" aria-busy={busy} disabled={busy} onPress={() => void submit()} style={[s.sheetButton, s.flex, { backgroundColor: c.primary }]}>{busy ? <ActivityIndicator color={c.onPrimary}/> : <Text style={[s.label, { color: c.onPrimary }]}>Salvar horários</Text>}</Pressable>
      </View>
    </View>}>
    {mealCategories.map(item => <View key={item.id} style={s.row}>
      <View style={s.flex}><Text style={[s.label, { color: c.text }]}>{item.label}</Text><Text style={[s.caption, { color: c.textMuted }]}>Padrão {mealCategoryTime(item.id)}</Text></View>
      <TimeField accessibilityLabel={`Horário de ${item.label}`} value={times[item.id] ?? ''} editable={!busy} invalid={Boolean(times[item.id] && !timePattern.test(times[item.id]!))} placeholder={mealCategoryTime(item.id) ?? 'HH:MM'} onChangeText={text => { setError(''); setTimes(current => ({ ...current, [item.id]: text })); }} style={{ width: 150 }}/>
    </View>)}
  </BottomSheet>;
}

export function MealWhenFields({ value, category, disabled }: { value: ReturnType<typeof useMealWhen>; category?: MealCategory | null; disabled: boolean }) {
  const { colors: c } = useAppTheme();
  const { timeFor } = useMealCategoryTimes();
  const today = localDate(value.now), yesterday = shiftDate(today, -1);
  const otherDay = value.date !== today && value.date !== yesterday;
  const [editDate, setEditDate] = useState(false);
  // The screen behind already chose the day, so the form only shows it; the choices open on demand.
  const [dayOpen, setDayOpen] = useState(false);
  const dayLabel = value.date === today ? 'Hoje' : value.date === yesterday ? 'Ontem' : value.date ? formatRelativeDay(value.date) : 'Data inválida';
  const reference = timeFor(category), earlier = stepMealTime(value.customTime, -1), later = stepMealTime(value.customTime, 1);
  const chip = (selected: boolean) => [s.chip, { borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primarySoft : c.surface }];
  return <View style={s.section}>
    <Text style={[s.label, { color: c.text }]}>Quando você comeu?</Text>
    {!dayOpen ? <Pressable accessibilityRole="button" accessibilityLabel={`Dia da refeição: ${dayLabel}. Alterar dia`} disabled={disabled} onPress={() => { Keyboard.dismiss(); setDayOpen(true); }} style={[s.row, s.smallAction, { justifyContent: 'flex-start' }]}>
      <MaterialCommunityIcons name="calendar-outline" size={18} color={c.textMuted}/>
      <Text style={[s.caption, { color: c.text, fontWeight: '700' }]}>{dayLabel}</Text>
      <Text style={[s.caption, { color: c.link, fontWeight: '700' }]}>Alterar dia</Text>
    </Pressable> : <View accessibilityRole="radiogroup" accessibilityLabel="Dia da refeição" style={s.chips}>
      {([[today, 'Hoje'], [yesterday, 'Ontem']] as const).map(([day, label]) => <Pressable key={day} accessibilityRole="radio" accessibilityLabel={`Dia: ${label}`} aria-checked={value.date === day} disabled={disabled} onPress={() => { Keyboard.dismiss(); setEditDate(false); if (value.date !== day) value.setDateInput(isoDateToInput(day)); }} style={chip(value.date === day)}>
        <Text style={[s.caption, { color: c.text, fontWeight: '700' }]}>{label}</Text>
      </Pressable>)}
      <Pressable accessibilityRole="button" accessibilityLabel="Alterar data da refeição" aria-expanded={editDate} disabled={disabled} onPress={() => { Keyboard.dismiss(); setEditDate(current => !current); }} style={chip(otherDay || editDate)}>
        <MaterialCommunityIcons name="calendar-outline" size={16} color={c.link}/>
        <Text style={[s.caption, { color: c.text, fontWeight: '700' }]}>{otherDay && value.date ? formatRelativeDay(value.date) : 'Outra data'}</Text>
      </Pressable>
    </View>}
    {dayOpen && editDate ? <FormInput accessibilityLabel="Data da refeição" value={value.dateInput} editable={!disabled} onChangeText={value.setDateInput} keyboardType="number-pad" maxLength={10} placeholder="DD/MM/AAAA" placeholderTextColor={c.textMuted} style={[s.input, { color: c.text, backgroundColor: c.surface, borderColor: c.fieldBorder }]}/> : null}
    <View accessibilityRole="radiogroup" accessibilityLabel="Horário da refeição" style={s.row}>
      <Pressable accessibilityRole="radio" accessibilityLabel="Agora" aria-checked={value.mode === 'now'} aria-disabled={disabled || !value.canUseNow} disabled={disabled || !value.canUseNow} onPress={() => { Keyboard.dismiss(); value.chooseNow(); }} style={[s.timeChoice, { backgroundColor: value.mode === 'now' ? c.primarySoft : c.surface, borderColor: value.mode === 'now' ? c.primary : c.border, opacity: value.canUseNow ? 1 : .5 }]}><Text style={[s.label, { color: c.text }]}>Agora</Text><Text style={[s.caption, { color: c.textMuted }]}>{mealClock(value.now)} · ao salvar</Text></Pressable>
      <Pressable accessibilityRole="radio" accessibilityLabel="Selecionar horário" aria-checked={value.mode === 'custom'} disabled={disabled} onPress={() => { Keyboard.dismiss(); value.chooseCustom(); }} style={[s.timeChoice, { backgroundColor: value.mode === 'custom' ? c.primarySoft : c.surface, borderColor: value.mode === 'custom' ? c.primary : c.border }]}><Text style={[s.label, { color: c.text }]}>Outro horário</Text><Text style={[s.caption, { color: c.textMuted }]}>{value.mode === 'custom' ? value.customTime || 'HH:MM' : 'Escolher'}</Text></Pressable>
    </View>
    {value.mode === 'now' ? null : <>
      <View style={s.clockRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Diminuir horário em 30 minutos" disabled={disabled || earlier === null} aria-disabled={disabled || earlier === null} onPress={() => { if (earlier) value.setTime(earlier); }} style={[s.step, { backgroundColor: c.surfaceSoft, opacity: earlier === null ? .4 : 1 }]}><MaterialCommunityIcons name="minus" size={20} color={c.link}/><Text style={[s.caption, { color: c.link }]}>30 min</Text></Pressable>
        <FormInput accessibilityLabel="Horário exato (HH:MM)" value={value.customTime} editable={!disabled} onChangeText={value.setTime} keyboardType="numbers-and-punctuation" maxLength={5} placeholder="HH:MM" selectTextOnFocus style={[s.clock, { color: c.text, width: 104, minHeight: 56, textAlign: 'center', borderBottomWidth: 1, borderColor: c.fieldBorder }]}/>
        <Pressable accessibilityRole="button" accessibilityLabel="Aumentar horário em 30 minutos" disabled={disabled || later === null} aria-disabled={disabled || later === null} onPress={() => { if (later) value.setTime(later); }} style={[s.step, { backgroundColor: c.surfaceSoft, opacity: later === null ? .4 : 1 }]}><MaterialCommunityIcons name="plus" size={20} color={c.link}/><Text style={[s.caption, { color: c.link }]}>30 min</Text></Pressable>
      </View>
      {reference && reference !== value.customTime ? <Pressable accessibilityRole="button" accessibilityLabel={`Usar horário sugerido ${reference}`} disabled={disabled} onPress={() => { Keyboard.dismiss(); value.suggest(reference, true); }} style={s.smallAction}><Text style={[s.caption, { color: c.link }]}>Usar {reference} · referência para {mealCategoryLabel(category)?.toLocaleLowerCase('pt-BR')}</Text></Pressable> : null}
      {!value.canUseNow ? <Text style={[s.caption, { color: c.textMuted }]}>Para outra data, selecione o horário em que comeu.</Text> : null}
    </>}
  </View>;
}
const s = StyleSheet.create({
  section: { gap: 8 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, flex: { flex: 1 }, label: { ...Type.body, fontWeight: '700' }, caption: { ...Type.caption }, smallAction: { minHeight: 44, justifyContent: 'center' },
  categories: { gap: 8 }, category: { minHeight: 52, minWidth: 96, borderWidth: 1, borderRadius: Radius.lg, paddingHorizontal: 12, paddingVertical: 6, justifyContent: 'center' }, categoryLabel: { ...Type.label, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: Radius.pill, borderWidth: 1 },
  timeChoice: { flex: 1, minHeight: 56, borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, justifyContent: 'center' }, clockRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, clock: { ...Type.headline, fontWeight: '800', fontVariant: ['tabular-nums'] }, step: { width: 64, minHeight: 56, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', gap: 2 }, input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, padding: 12, ...Type.body },
  sheetFooter: { paddingHorizontal: 18, paddingBottom: 14, paddingTop: 6, gap: 8 }, sheetButton: { minHeight: 48, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', padding: 12 },
});
