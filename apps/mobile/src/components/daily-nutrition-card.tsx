import type { DailyNutritionSummary } from '@fit/contracts';
import { nutritionGoalInputSchema } from '@fit/contracts';
import { useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { useAppTheme } from '@/theme/theme-provider';
import { showToast } from '@/components/app-dialog';
import { BottomSheet } from '@/components/bottom-sheet';
import { FormInput } from '@/components/form-input';
import { Pressable } from '@/components/pressable';
import { Skeleton, SkeletonGroup } from '@/components/skeleton';
import { Radius, Type } from '@/constants/theme';
import { formatNumber } from '@/utils/numbers';

const kcal = (value: number) => `${Math.round(value).toLocaleString('pt-BR')} kcal`;

/** Share of the day's calories coming from each macronutrient (4/4/9 kcal per gram). */
function MacroBar({ protein, carbs, fat }: { protein: number; carbs: number; fat: number }) {
  const { colors: c } = useAppTheme();
  const parts = [
    { label: 'Proteínas', grams: protein, energy: protein * 4, color: c.primary },
    { label: 'Carboidratos', grams: carbs, energy: carbs * 4, color: c.accent },
    { label: 'Gorduras', grams: fat, energy: fat * 9, color: c.warning },
  ];
  const total = parts.reduce((sum, part) => sum + part.energy, 0);
  return <View style={{ gap: 8 }}>
    <View accessible={false} style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: c.surfaceSoft, gap: total ? 2 : 0 }}>
      {total ? parts.map(part => <View key={part.label} style={{ flex: part.energy || .0001, backgroundColor: part.color }}/>) : null}
    </View>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {parts.map(part => <View key={part.label} style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: part.color }}/><Text numberOfLines={1} style={{ ...Type.caption, color: c.textMuted, flex: 1 }}>{part.label}</Text></View>
        <Text style={{ ...Type.body, color: c.text, fontWeight: '700' }}>{formatNumber(part.grams)} g</Text>
      </View>)}
    </View>
  </View>;
}

export function DailyNutritionCard({ summary, loading, error, onRefresh, onRegister, onDetails }: { summary: DailyNutritionSummary | null; loading: boolean; error: string; onRefresh(): void; onRegister(): void; onDetails?(): void }) {
  const { colors: c } = useAppTheme();
  const [editing, setEditing] = useState(false);
  const goal = summary?.consumptionGoal;
  const over = (goal?.remainingCalories ?? 0) < 0;
  return <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: Radius.xxl, padding: 16, gap: 14 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text accessibilityRole="header" style={{ ...Type.label, color: c.textMuted, fontWeight: '700', letterSpacing: .4, textTransform: 'uppercase', flex: 1 }}>Alimentação do dia</Text>
      <Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ ...Type.label, color: c.link, fontWeight: '700' }}>{goal?.targetCalories ? 'Editar meta' : 'Definir meta'}</Text></Pressable>
    </View>
    {summary ? <>
      <View style={{ gap: 8 }}>
        <Text accessibilityLiveRegion="polite" style={{ ...Type.display, color: c.text, fontWeight: '800' }}>{kcal(summary.consumed?.calories ?? 0)} <Text style={{ ...Type.label, fontWeight: '500', color: c.textMuted }}>consumidas</Text></Text>
        {goal?.targetCalories != null ? <>
          <View accessibilityRole="progressbar" accessibilityLabel="Consumo em relação à meta diária" accessibilityValue={{ min: 0, max: 100, now: Math.round((goal.progress ?? 0) * 100) }} style={{ height: 10, borderRadius: 5, backgroundColor: c.surfaceSoft, overflow: 'hidden' }}><View style={{ height: '100%', borderRadius: 5, width: `${(goal.progress ?? 0) * 100}%`, backgroundColor: over ? c.warning : c.link }}/></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ ...Type.label, color: over ? c.warning : c.text, fontWeight: '700' }}>{over ? `${kcal(Math.abs(goal.remainingCalories!))} acima da meta` : `${kcal(goal.remainingCalories ?? 0)} restantes`}</Text>
            <Text style={{ ...Type.label, color: c.textMuted }}>Meta {kcal(goal.targetCalories)}</Text>
          </View>
        </> : <Text style={{ ...Type.label, color: c.textMuted }}>Sem meta de consumo definida.</Text>}
      </View>
      {summary.consumed ? <MacroBar protein={summary.consumed.protein} carbs={summary.consumed.carbs} fat={summary.consumed.fat}/> : <Text style={{ ...Type.label, color: c.textMuted }}>Nenhuma refeição registrada nesta data.</Text>}
    </> : loading ? <SkeletonGroup label="Carregando alimentação do dia" style={{ gap: 12 }}><Skeleton width="60%" height={34}/><Skeleton height={10}/><Skeleton width="80%" height={14}/></SkeletonGroup> : null}
    {error ? <View accessibilityRole="alert" style={{ gap: 4 }}><Text style={{ ...Type.label, color: c.danger }}>{error}</Text><Pressable accessibilityRole="button" onPress={onRefresh} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text style={{ ...Type.label, color: c.link, fontWeight: '700' }}>Tentar novamente</Text></Pressable></View> : null}
    <Pressable accessibilityRole="button" onPress={onRegister} style={{ minHeight: 52, paddingHorizontal: 12, borderRadius: Radius.lg, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}><Text style={{ ...Type.body, color: c.onPrimary, fontWeight: '800' }}>Registrar refeição</Text></Pressable>
    {onDetails ? <Pressable accessibilityRole="button" onPress={onDetails} style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}><Text style={{ ...Type.label, color: c.link, fontWeight: '700' }}>Ver e editar refeições</Text></Pressable> : null}
    {editing ? <NutritionGoalForm initial={goal?.targetCalories ?? null} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onRefresh(); }}/> : null}
  </View>;
}

function NutritionGoalForm({ initial, onClose, onSaved }: { initial: number | null; onClose(): void; onSaved(): void }) {
  const { colors: c } = useAppTheme(); const { api } = useAuth();
  const [value, setValue] = useState(initial == null ? '' : String(initial)); const [busy, setBusy] = useState(false); const lock = useRef(false); const [error, setError] = useState('');
  const save = async () => {
    if (lock.current) return;
    const parsed = nutritionGoalInputSchema.safeParse({ targetCalories: value.trim() ? Number(value) : null });
    if (!parsed.success) { setError('Informe um valor inteiro positivo de até 30.000 kcal, ou deixe vazio para remover a meta.'); return; }
    lock.current = true; setBusy(true); setError('');
    try { await api.saveNutritionGoal(parsed.data); showToast(parsed.data.targetCalories == null ? 'Meta removida.' : 'Meta salva.'); onSaved(); } catch { setError('Não foi possível salvar a meta. Tente novamente.'); } finally { lock.current = false; setBusy(false); }
  };
  return <BottomSheet visible form onClose={() => { if (!lock.current) onClose(); }} title="Meta diária de consumo" subtitle="Informe a meta que você já utiliza. A Orami não calcula recomendação alimentar." backdropLabel="Fechar meta diária"
    footer={<View style={{ paddingHorizontal: 18, paddingBottom: 14, paddingTop: 6, gap: 8 }}>
      {error ? <Text accessibilityRole="alert" style={{ ...Type.label, color: c.danger }}>{error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void save()} style={{ minHeight: 52, justifyContent: 'center', alignItems: 'center', backgroundColor: c.primary, borderRadius: Radius.lg }}>{busy ? <ActivityIndicator color={c.onPrimary}/> : <Text style={{ ...Type.body, color: c.onPrimary, fontWeight: '800' }}>Salvar meta</Text>}</Pressable>
    </View>}>
    <Text style={{ ...Type.label, color: c.textMuted, fontWeight: '700' }}>Calorias por dia (kcal)</Text>
    <FormInput accessibilityLabel="Meta diária em kcal" keyboardType="number-pad" value={value} editable={!busy} onChangeText={text => setValue(text.replace(/\D/g, ''))} maxLength={5} placeholder="Ex.: 2200" style={{ borderWidth: 1, borderRadius: Radius.md, padding: 14 }} />
    <Text style={{ ...Type.caption, color: c.textMuted }}>O restante do dia é a meta menos as calorias registradas; exercícios não alteram a meta. Deixe vazio para remover.</Text>
  </BottomSheet>;
}
