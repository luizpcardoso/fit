import { FormScrollView as ScrollView } from '@/components/form-scroll-view';
import { FormInput as TextInput } from '@/components/form-input';
import { useAuth } from '@/auth/auth-context';
import { showToast } from '@/components/app-dialog';
import MaterialCommunityIcons from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { Radius, Type, type AppPalette } from '@/constants/theme';
import { useAppTheme } from '@/theme/theme-provider';
import { birthDateToIso, formatBirthDateInput, isoDateToBirthDate } from '@/utils/date-input';
import { localDate } from '@/utils/dates';
import { formatIntegerInput, formatWeightInput } from '@/utils/input-format';
import { ApiClientError } from '@fit/api-client';
import { BODY_WEIGHT_MAX_KG, BODY_WEIGHT_MIN_KG, type EstimationSex, type PrimaryGoal, type UpdateProfileInput } from '@fit/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Step = 'goal' | 'estimate' | 'training';
const steps: Step[] = ['goal', 'estimate', 'training'];
const goals: { value: PrimaryGoal; label: string; detail: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[] = [
  { value: 'lose_weight', label: 'Reduzir peso', detail: 'Acompanhar consumo e gasto do dia', icon: 'trending-down' },
  { value: 'maintain', label: 'Manter o peso', detail: 'Equilibrar alimentação e rotina', icon: 'scale-balance' },
  { value: 'gain_muscle', label: 'Ganhar massa muscular', detail: 'Treinos com fichas e séries', icon: 'arm-flex-outline' },
  { value: 'performance', label: 'Melhorar desempenho', detail: 'Treinos e cardio com constância', icon: 'run-fast' },
];
const sexOptions = [{ value: 'female', label: 'Feminino' }, { value: 'male', label: 'Masculino' }] as const;
type Errors = Partial<Record<'birthDate' | 'height' | 'weight' | 'form', string>>;
const numeric = (value: string) => Number(value.replace(',', '.'));

/**
 * First access, right after creating the account: objective, estimate data and weekly training
 * goal. Every step can be skipped; whatever is filled is saved when moving on. With `only=estimate`
 * the same estimate step is the single place to fill missing data later (Início and Nutrição).
 */
export default function WelcomeScreen() {
  const { colors: c } = useAppTheme(); const s = styles(c);
  const params = useLocalSearchParams<{ only?: string; weight?: string }>();
  const single = params.only === 'estimate';
  const { user, api, updateProfile } = useAuth();
  const [index, setIndex] = useState(single ? 1 : 0);
  const step = steps[index];
  const [goal, setGoal] = useState<PrimaryGoal | null>(user?.primaryGoal ?? null);
  const [birthDate, setBirthDate] = useState(isoDateToBirthDate(user?.birthDate));
  const [height, setHeight] = useState(user?.heightCm ? String(user.heightCm) : '');
  const [sex, setSex] = useState<EstimationSex | null>(user?.estimationSex ?? null);
  const [weight, setWeight] = useState('');
  // Going back and forward must not record the same weight twice.
  const [savedWeight, setSavedWeight] = useState<number | null>(null);
  const [target, setTarget] = useState(3);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const showWeight = !single || params.weight === '1';

  const close = (message?: string) => {
    if (message) showToast(message);
    if (router.canGoBack()) router.back(); else router.replace('/');
  };
  const failure = (error: unknown) => error instanceof ApiClientError && error.status === 400 ? 'Revise os dados e tente novamente.' : 'Não foi possível salvar. Confira a conexão e tente novamente.';

  const saveGoal = async () => { if (goal && goal !== user?.primaryGoal) await updateProfile({ primaryGoal: goal }); };
  const saveEstimate = async () => {
    const found: Errors = {};
    const birthIso = birthDate.trim() ? birthDateToIso(birthDate) : null;
    if (birthDate.trim() && !birthIso) found.birthDate = 'Informe uma data válida no formato DD/MM/AAAA.';
    const heightCm = height.trim() ? Number(height) : null;
    if (heightCm !== null && (!Number.isInteger(heightCm) || heightCm < 80 || heightCm > 250)) found.height = 'Informe uma altura entre 80 e 250 cm.';
    const weightKg = showWeight && weight.trim() ? numeric(weight) : null;
    if (weightKg !== null && (!Number.isFinite(weightKg) || weightKg < BODY_WEIGHT_MIN_KG || weightKg > BODY_WEIGHT_MAX_KG)) found.weight = `Informe um peso entre ${BODY_WEIGHT_MIN_KG} e ${BODY_WEIGHT_MAX_KG} kg.`;
    setErrors(found);
    if (Object.keys(found).length) return false;
    // Only filled fields are sent: leaving one blank here never erases what the profile already has.
    const changes: UpdateProfileInput = {};
    if (birthIso && birthIso !== user?.birthDate) changes.birthDate = birthIso;
    if (heightCm !== null && heightCm !== user?.heightCm) changes.heightCm = heightCm;
    if (sex && sex !== user?.estimationSex) changes.estimationSex = sex;
    if (Object.keys(changes).length) await updateProfile(changes);
    if (weightKg !== null && weightKg !== savedWeight) { await api.createBodyMeasurement({ date: localDate(), weightKg }); setSavedWeight(weightKg); }
    return true;
  };
  const saveTraining = () => api.updateWorkoutGoal({ weeklyTarget: target, mode: 'flexible', schedule: [] });

  const next = async () => {
    if (busy) return;
    setBusy(true); setErrors({});
    try {
      if (step === 'goal') { await saveGoal(); setIndex(1); }
      else if (step === 'estimate') {
        if (!(await saveEstimate())) return;
        if (single) close('Dados salvos.'); else setIndex(2);
      } else { await saveTraining(); close('Tudo pronto. Bom começo!'); }
    } catch (error) { setErrors({ form: failure(error) }); }
    finally { setBusy(false); }
  };
  const skip = () => { setErrors({}); if (index < steps.length - 1) setIndex(index + 1); else close(); };
  const back = () => { setErrors({}); if (single || index === 0) close(); else setIndex(index - 1); };

  const title = { goal: 'Qual é o seu objetivo?', estimate: 'Dados para estimar seu gasto', training: 'Quantos treinos por semana?' }[step];
  const subtitle = {
    goal: 'Fica salvo no seu perfil, que é privado. Dá para mudar quando quiser.',
    estimate: 'Privados. Usados só para calcular o gasto calórico do dia. Preencha o que souber agora.',
    training: 'Meta flexível: vale qualquer dia da semana, de segunda a domingo. Dias específicos podem ser planejados depois no Início.',
  }[step];
  const last = single || step === 'training';

  return <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
    <View style={s.top}>
      <View style={s.topInner}>
        <Pressable accessibilityRole="button" accessibilityLabel={index === 0 || single ? 'Fechar' : 'Voltar ao passo anterior'} onPress={back} style={s.iconButton}>
          <MaterialCommunityIcons name={index === 0 || single ? 'close' : 'chevron-left'} size={24} color={c.link} />
        </Pressable>
        {single ? <Text style={s.stepText}>Completar dados</Text> : <View style={s.progressWrap}>
          <Text style={s.progressText}>Passo {index + 1} de {steps.length}</Text>
          <View accessibilityRole="progressbar" accessibilityLabel="Configuração inicial" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={index + 1} style={s.dots}>
            {steps.map((item, position) => <View key={item} style={[s.dot, position <= index && s.dotDone]} />)}
          </View>
        </View>}
        {single ? <View style={s.iconButton} /> : <Pressable accessibilityRole="button" accessibilityLabel="Pular configuração inicial" onPress={() => close()} style={s.skipAll}>
          <Text style={s.link}>Pular tudo</Text>
        </Pressable>}
      </View>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
      <View>
        <Text accessibilityRole="header" style={s.title}>{title}</Text>
        <Text style={s.subtitle}>{subtitle}</Text>
      </View>
      {step === 'goal' ? <View accessibilityRole="radiogroup" accessibilityLabel="Objetivo principal" style={s.stack}>
        {goals.map(option => {
          const selected = goal === option.value;
          return <Pressable key={option.value} accessibilityRole="radio" aria-checked={selected} accessibilityLabel={option.label} onPress={() => setGoal(selected ? null : option.value)} style={[s.option, selected && s.optionSelected]}>
            <View style={[s.optionIcon, selected && s.optionIconSelected]}><MaterialCommunityIcons name={option.icon} size={22} color={selected ? c.onPrimary : c.link} /></View>
            <View style={s.grow}>
              <Text style={s.optionTitle}>{option.label}</Text>
              <Text style={s.muted}>{option.detail}</Text>
            </View>
            <MaterialCommunityIcons name={selected ? 'radiobox-marked' : 'radiobox-blank'} size={22} color={selected ? c.link : c.textMuted} />
          </Pressable>;
        })}
      </View> : null}
      {step === 'estimate' ? <View style={s.card}>
        <Field label="Data de nascimento" error={errors.birthDate} hint="Digite só os números. Ex.: 07051994 vira 07/05/1994." s={s}>
          <TextInput accessibilityLabel="Data de nascimento" aria-invalid={!!errors.birthDate} value={birthDate} onChangeText={value => { setBirthDate(formatBirthDateInput(value)); setErrors(current => ({ ...current, birthDate: undefined })); }} placeholder="DD/MM/AAAA" keyboardType="number-pad" inputMode="numeric" maxLength={10} style={[s.input, errors.birthDate && s.inputError]} />
        </Field>
        <View style={s.row}>
          <View style={s.grow}><Field label="Altura (cm)" error={errors.height} s={s}>
            <TextInput accessibilityLabel="Altura em centímetros" aria-invalid={!!errors.height} value={height} onChangeText={value => { setHeight(formatIntegerInput(value, 3)); setErrors(current => ({ ...current, height: undefined })); }} placeholder="Ex.: 174" keyboardType="number-pad" inputMode="numeric" maxLength={3} style={[s.input, errors.height && s.inputError]} />
          </Field></View>
          {showWeight ? <View style={s.grow}><Field label="Peso atual (kg)" error={errors.weight} s={s}>
            <TextInput accessibilityLabel="Peso atual em quilos" aria-invalid={!!errors.weight} value={weight} onChangeText={value => { setWeight(formatWeightInput(value)); setErrors(current => ({ ...current, weight: undefined })); }} placeholder="Ex.: 72,5" keyboardType="decimal-pad" inputMode="decimal" maxLength={6} style={[s.input, errors.weight && s.inputError]} />
          </Field></View> : null}
        </View>
        <Field label="Base para estimativas" hint="As fórmulas usam valores de referência feminino ou masculino. Isso é independente do seu gênero." s={s}>
          <Segmented label="Base para estimativas" options={sexOptions} value={sex} onChange={value => setSex(value)} />
        </Field>
      </View> : null}
      {step === 'training' ? <View style={s.card}>
        <View style={s.stepper}>
          <Pressable accessibilityRole="button" accessibilityLabel="Diminuir treinos por semana" aria-disabled={target <= 1} disabled={target <= 1} onPress={() => setTarget(value => Math.max(1, value - 1))} style={[s.stepperButton, target <= 1 && s.disabled]}>
            <MaterialCommunityIcons name="minus" size={24} color={c.link} />
          </Pressable>
          <View accessibilityLiveRegion="polite" style={s.stepperValue}>
            <Text style={s.targetValue}>{target}</Text>
            <Text style={s.muted}>{target === 1 ? 'treino por semana' : 'treinos por semana'}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Aumentar treinos por semana" aria-disabled={target >= 7} disabled={target >= 7} onPress={() => setTarget(value => Math.min(7, value + 1))} style={[s.stepperButton, target >= 7 && s.disabled]}>
            <MaterialCommunityIcons name="plus" size={24} color={c.link} />
          </Pressable>
        </View>
        <Text style={s.muted}>Contam os treinos das suas fichas; o cardio é registrado à parte. Para começar, crie uma ficha ou escolha uma sugerida na aba Fitness.</Text>
      </View> : null}
    </ScrollView>
    <View style={s.footer}>
      <View style={s.footerInner}>
        {errors.form ? <Text accessibilityRole="alert" style={s.error}>{errors.form}</Text> : null}
        <View style={s.row}>
          {single ? null : <Pressable accessibilityRole="button" onPress={skip} disabled={busy} style={s.secondary}>
            <Text style={s.link}>Agora não</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" aria-disabled={busy} aria-busy={busy} disabled={busy} onPress={() => void next()} style={[s.primary, busy && s.disabled]}>
            {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={s.primaryText}>{single ? 'Salvar dados' : last ? 'Concluir' : 'Continuar'}</Text>}
          </Pressable>
        </View>
      </View>
    </View>
  </SafeAreaView>;
}

function Field({ label, error, hint, children, s }: { label: string; error?: string; hint?: string; children: ReactNode; s: ReturnType<typeof styles> }) {
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    {children}
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : hint ? <Text style={s.hint}>{hint}</Text> : null}
  </View>;
}

const styles = (c: AppPalette) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  top: { borderBottomWidth: 1, borderBottomColor: c.border, paddingHorizontal: 16, paddingVertical: 4, backgroundColor: c.background },
  topInner: { minHeight: 52, maxWidth: 720, width: '100%', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconButton: { width: 44, height: 44, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  progressWrap: { flex: 1, alignItems: 'center', gap: 6 },
  stepText: { flex: 1, textAlign: 'center', ...Type.caption, color: c.textMuted, fontWeight: '700' },
  progressText: { ...Type.caption, color: c.textMuted, fontWeight: '700' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 28, height: 6, borderRadius: 3, backgroundColor: c.surfaceSoft },
  dotDone: { backgroundColor: c.primary },
  skipAll: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  content: { padding: 20, paddingBottom: 40, gap: 20, maxWidth: 720, width: '100%', alignSelf: 'center' },
  title: { ...Type.headline, fontWeight: '800', color: c.text },
  subtitle: { ...Type.label, color: c.textMuted, marginTop: 6 },
  stack: { gap: 10 },
  option: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: Radius.lg, borderWidth: 1, borderColor: c.fieldBorder, backgroundColor: c.surface },
  optionSelected: { borderColor: c.primary, borderWidth: 2, padding: 13 },
  optionIcon: { width: 42, height: 42, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primarySoft },
  optionIconSelected: { backgroundColor: c.primary },
  optionTitle: { ...Type.body, fontWeight: '800', color: c.text },
  grow: { flex: 1, minWidth: 0 },
  muted: { ...Type.caption, color: c.textMuted },
  card: { gap: 16, padding: 16, borderRadius: Radius.xl, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  row: { flexDirection: 'row', gap: 12 },
  field: { gap: 6 },
  label: { ...Type.label, fontWeight: '700', color: c.text },
  hint: { ...Type.caption, color: c.textMuted },
  input: { height: 48, borderRadius: Radius.md, borderWidth: 1, borderColor: c.fieldBorder, backgroundColor: c.surface, paddingHorizontal: 14, color: c.text },
  inputError: { borderColor: c.danger },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepperButton: { width: 52, height: 52, borderRadius: Radius.lg, borderWidth: 1, borderColor: c.fieldBorder, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  stepperValue: { flex: 1, alignItems: 'center' },
  targetValue: { fontSize: 44, lineHeight: 52, fontWeight: '800', color: c.text, fontVariant: ['tabular-nums'] },
  footer: { borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.surface, paddingHorizontal: 16, paddingVertical: 12 },
  footerInner: { maxWidth: 720, width: '100%', alignSelf: 'center', gap: 8 },
  secondary: { minHeight: 52, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.lg },
  primary: { flex: 1, height: 52, borderRadius: Radius.lg, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { ...Type.body, color: c.onPrimary, fontWeight: '800' },
  link: { ...Type.label, color: c.link, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  error: { ...Type.caption, color: c.danger, fontWeight: '600' },
});
