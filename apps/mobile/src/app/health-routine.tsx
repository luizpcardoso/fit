import { HealthIllustration } from '@/components/health-illustration';
import { RetroactiveHealthModal } from '@/components/retroactive-health-modal';
import { SceneThumb } from '@/components/scene';
import { formatWeekdays } from '@/components/weekday-picker';
import { renderFormListScroll } from '@/components/form-list-scroll';
import { FormInput as TextInput } from '@/components/form-input';
import { useLoadMore } from '@/hooks/use-load-more';
import { LoadMore } from '@/components/load-more';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { showToast } from '@/components/app-dialog';
import { FixedScreenHeader } from '@/components/screen-header';
import { useAuth } from '@/auth/auth-context';
import { HealthItemForm } from '@/components/health-item-form';
import { HealthTodayModal } from '@/components/health-today-modal';
import { CardShadow, type AppPalette } from '@/constants/theme';
import { localDay, useHealthClock, useHealthRoutine } from '@/hooks/use-health-routine';
import { useAppTheme } from '@/theme/theme-provider';
import { healthDose, isHealthIntakeLate } from '@/utils/health';
import MaterialCommunityIcons from '@/components/icon';
import type { HealthItem, HealthKind, HealthTodayItem } from '@fit/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Pressable } from '@/components/pressable';
import { DoseRow, useDoseActions } from '@/components/health-dose-rows';
import { SkeletonCard, SkeletonGroup } from '@/components/skeleton';
import { Radius, Type } from '@/constants/theme';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function HealthRoutineScreen() {
  const { kind: requestedKind } = useLocalSearchParams<{ kind?: string }>();
  const kind: HealthKind = requestedKind === 'medication' ? 'medication' : 'supplement';
  return <HealthRoutineView key={kind} kind={kind} />;
}

function HealthRoutineView({ kind }: { kind: HealthKind }) {
  const { colors: c, scheme } = useAppTheme();
  const s = styles(c);
  const { api } = useAuth();
  const dimensions = useWindowDimensions();
  const [deleting, setDeleting] = useState<HealthItem | null>(null);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  // The list is fetched from the server: wait for a pause in typing instead of one request per key.
  useEffect(() => { const timer = setTimeout(() => setSearch(query.trim()), 300); return () => clearTimeout(timer); }, [query]);
  const [filter, setFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [form, setForm] = useState<{ item: HealthItem | null } | null>(null);
  const [retroactive, setRetroactive] = useState(false);
  const [register, setRegister] = useState<{ id?: string; section?: 'routine' | 'occasional' } | null>(null);
  const now = useHealthClock();
  const date = localDay(now);
  const routine = useHealthRoutine(kind, date);
  const medication = kind === 'medication';
  const title = medication ? 'Medicamentos' : 'Suplementos';
  const singular = medication ? 'medicamento' : 'suplemento';
  // A personal routine is usually short: one continuous list, with more loaded only for long ones.
  const loadPage = useCallback((page: number) => api.getHealthItemsPage(kind, { page, pageSize: 20, search, status: filter }), [api, kind, search, filter]);
  const paged = useLoadMore(loadPage);
  const items = paged.items;
  // While a typed search waits for its pause, the list is already "being filtered".
  const filtering = Boolean(query.trim() || search) || filter !== 'all';
  // With nothing registered yet, search, filters and counters have nothing to act on.
  const catalogEmpty = !filtering && !paged.loading && !paged.error && paged.total === 0;
  const refresh = async () => { await Promise.all([routine.refresh(), paged.reload()]); };
  const [refreshing, setRefreshing] = useState(false);
  const doses = useDoseActions({ kind, date, daily: routine.daily, onUpdated: routine.refresh });
  const entries = routine.daily?.items ?? [];
  const late = entries.filter(entry => !doses.isTaken(entry) && isHealthIntakeLate(entry, date, now)).length;
  // The day's agenda: scheduled doses in time order, grouped by part of the day; dismissed ones go last.
  const scheduled = entries.filter(entry => !entry.dismissedAt || doses.isTaken(entry)).sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99') || a.item.name.localeCompare(b.item.name, 'pt-BR'));
  const dismissedToday = entries.filter(entry => entry.dismissedAt && !doses.isTaken(entry));
  const periods = ([['Manhã', (time: string | null) => time !== null && time < '12:00'], ['Tarde', (time: string | null) => time !== null && time >= '12:00' && time < '18:00'], ['Noite', (time: string | null) => time !== null && time >= '18:00'], ['A qualquer hora', (time: string | null) => time === null]] as const)
    .map(([label, match]) => ({ label, rows: scheduled.filter(entry => match(entry.time)) })).filter(group => group.rows.length);
  const takenCount = scheduled.filter(entry => doses.isTaken(entry)).length;
  const progress = scheduled.length ? takenCount / scheduled.length : 0;
  const doseRow = (entry: HealthTodayItem) => <DoseRow key={`${entry.item.id}:${entry.slot}`} showItem entry={entry} taken={doses.isTaken(entry)} late={isHealthIntakeLate(entry, date, now)} busy={doses.isBusy(entry)}
    onToggle={() => void doses.setTaken([entry], !doses.isTaken(entry))} onDismiss={dismissed => void doses.setDismissed(entry, dismissed)}/>;

  return <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
    <FixedScreenHeader backLabel="Saúde" onBack={() => router.dismissTo('/health')} />
    <View style={s.frame}>
    <FlatList renderScrollComponent={renderFormListScroll}
      ListHeaderComponent={<View style={s.headerContent}>

        <View style={s.header}>
          <View style={s.flex}>
            <Text accessibilityRole="header" style={[s.title, dimensions.width < 370 && { fontSize: 22 }]}>{title}</Text>
            <Text style={s.subtitle}>{medication ? 'Marque as doses de hoje e organize seus horários' : 'Marque as doses de hoje e mantenha a rotina em dia'}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Cadastrar ${singular}`} onPress={() => setForm({ item: null })} style={s.addTop}>
            <Text style={s.addTopText}>Cadastrar</Text>
          </Pressable>
        </View>

        <View style={s.summary}>
          <View style={s.summaryTop}>
            <Text style={s.summaryLabel}>Doses de hoje</Text>
            <Text style={s.total}>{routine.daily && scheduled.length ? `${takenCount}/${scheduled.length}` : '—'}</Text>
          </View>
          <View accessibilityRole="progressbar" accessibilityLabel="Doses registradas hoje" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} style={s.track}><View style={s.trackBase}/><View style={[s.fill, { width: `${progress * 100}%` }]}/></View>
          <Text style={[s.summaryMuted, late > 0 && { color: c.heroWarning }]}>{routine.daily ? late ? `${late} ${late === 1 ? 'dose atrasada' : 'doses atrasadas'}` : scheduled.length - takenCount ? `${scheduled.length - takenCount} ${scheduled.length - takenCount === 1 ? 'dose pendente' : 'doses pendentes'}` : scheduled.length ? 'Tudo registrado ✓' : 'Sem programação para hoje' : routine.loading ? 'Carregando…' : 'Indisponível'}{dismissedToday.length ? ` · ${dismissedToday.length} ${dismissedToday.length === 1 ? 'dispensada' : 'dispensadas'}` : ''}</Text>
        </View>

        {doses.error ? <View accessibilityRole="alert" style={s.errorBox}><Text style={s.errorText}>{doses.error}</Text></View> : null}
        {!routine.daily && routine.loading ? <SkeletonGroup label="Carregando doses de hoje"><SkeletonCard lines={2}/></SkeletonGroup> : null}
        {periods.map(group => <View key={group.label} style={s.period}>
          <Text style={s.periodTitle}>{group.label}</Text>
          {group.rows.map(doseRow)}
        </View>)}
        {dismissedToday.length ? <View style={s.period}>
          <Text style={s.periodTitle}>Dispensadas hoje</Text>
          {dismissedToday.map(doseRow)}
        </View> : null}
        {routine.occasional?.count ? <Text style={s.muted}>{routine.occasional.count} {routine.occasional.count === 1 ? 'tomada eventual' : 'tomadas eventuais'} hoje · fora da rotina</Text> : null}
        <Pressable accessibilityRole="button" onPress={()=>setRetroactive(true)} style={s.pastLink}><MaterialCommunityIcons name="calendar-clock-outline" size={18} color={c.link}/><Text style={s.link}>Registrar em data anterior</Text></Pressable>
        <View style={s.listHeader}>
          <View style={s.flex}>
            <Text style={s.listTitle}>Meus {title.toLocaleLowerCase('pt-BR')}</Text>
            <Text style={s.listSubtitle}>Toque em um cadastro para ver ou editar os detalhes</Text>
          </View>
        </View>
        {catalogEmpty ? null : <><TextInput keyboardAppearance={scheme} placeholderTextColor={c.textMuted} accessibilityLabel={`Buscar ${title.toLocaleLowerCase('pt-BR')}`} value={query} onChangeText={setQuery} placeholder={medication ? 'Ex.: Losartana' : 'Ex.: Creatina'} style={s.search} clearButtonMode="while-editing" />
        <View style={s.filterRow}>
          {([['all', 'Todos'], ['active', 'Ativos'], ['paused', 'Pausados']] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="radio" aria-checked={filter === value} onPress={() => setFilter(value)} style={[s.filter, filter === value && s.filterSelected]}><Text style={[s.filterText, filter === value && s.filterTextSelected]}>{label}</Text></Pressable>)}
          <Text style={s.resultCount}>{paged.total} {paged.total === 1 ? 'cadastro' : 'cadastros'}</Text>
        </View></>}
        {paged.error || routine.error ? <View accessibilityRole="alert" style={s.errorBox}><Text style={s.errorText}>{paged.error || routine.error}</Text><Pressable accessibilityRole="button" onPress={() => void refresh()} style={s.retry}><Text style={s.link}>Tentar novamente</Text></Pressable></View> : null}
      </View>}
      data={items}
      keyExtractor={item => item.id}
      style={{ flex: 1 }}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
      refreshing={refreshing}
      ListFooterComponent={<LoadMore shown={items.length} total={paged.total} hasMore={paged.hasMore} loading={paged.loadingMore} error={items.length ? paged.error : ''} onPress={() => void paged.loadMore()} noun="cadastros" />}
      onRefresh={() => { setRefreshing(true); void refresh().finally(() => setRefreshing(false)); }}

      ListEmptyComponent={paged.loading ? <SkeletonGroup label="Carregando cadastros" style={{ gap: 10 }}><SkeletonCard lines={2}/><SkeletonCard lines={2}/></SkeletonGroup> : paged.error ? undefined : <View style={s.empty}>
        {filtering ? <View style={s.emptyIcon}><MaterialCommunityIcons name="magnify" size={27} color={c.link} /></View> : <SceneThumb scene={medication ? 'thumbMedication' : 'thumbSupplement'} size={88} />}
        <Text style={s.emptyTitle}>{filtering ? 'Nenhum resultado' : `Seu primeiro ${singular}`}</Text>
        <Text style={s.muted}>{filtering ? 'Tente outro nome ou filtro.' : 'Cadastre os itens da sua rotina. Depois, toque em ✓ para registrar cada tomada.'}</Text>
        {!filtering ? <Pressable accessibilityRole="button" style={s.emptyButton} onPress={() => setForm({ item: null })}><Text style={s.addText}>Cadastrar {singular}</Text></Pressable> : null}
      </View>}
      renderItem={({ item }) => {
        const own = entries.filter(entry => entry.item.id === item.id);
        // Doses dismissed for the day leave the counter, like in the summary above.
        const counted = own.filter(entry => !entry.dismissedAt || doses.isTaken(entry));
        const taken = counted.filter(entry => doses.isTaken(entry)).length;
        const skipped = own.length - counted.length;
        // Weekday-limited items have no doses outside their days: no counter and nothing to register today.
        const eventual = item.usageMode === 'occasional';
        const eventualTaken = routine.occasional?.intakes.filter(intake => intake.itemId === item.id).length ?? 0;
        const offToday = !eventual && item.active && Boolean(routine.daily) && !own.length;
        return <View style={[s.itemRow, CardShadow]}>
          <HealthIllustration item={item} kind={kind}/>
          <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${item.name}`} style={s.itemBody} onPress={() => setForm({ item })}>
            <Text numberOfLines={1} style={s.itemName}>{item.name}</Text>
            <Text numberOfLines={1} style={s.itemDose}>{healthDose(item)}</Text>
            <Text numberOfLines={1} style={s.itemTimes}>{eventual ? 'Eventual · registrar quando usar' : [item.times.length ? [...item.times].sort().join(' · ') : `${item.dailyFrequency} tomada(s) · sem horário`, ...(item.weekdays ? [formatWeekdays(item.weekdays)] : [])].join(' · ')}</Text>
            <Text style={offToday ? s.offToday : item.active ? s.itemStatus : s.paused}>{!item.active ? 'Pausado · toque para editar' : eventual ? `${eventualTaken} ${eventualTaken === 1 ? 'tomada eventual' : 'tomadas eventuais'} hoje` : offToday ? 'Não previsto para hoje' : `${taken}/${counted.length} ${counted.length === 1 ? 'dose' : 'doses'} hoje${skipped ? ` · ${skipped} ${skipped === 1 ? 'dispensada' : 'dispensadas'}` : ''}`}</Text>
          </Pressable>
          {item.active && !offToday ? <Pressable accessibilityRole="button" accessibilityLabel={`Registrar tomada de ${item.name}`} style={s.register} onPress={() => setRegister({ id: item.id, section: eventual ? 'occasional' : 'routine' })}><MaterialCommunityIcons name="check" size={20} color={c.link} /></Pressable> : null}
        </View>;
      }}
    />
    </View>
    {deleting ? <ConfirmDialog title={`Excluir ${singular}?`} message={`${deleting.name} deixará de aparecer na rotina. As tomadas já registradas serão preservadas. Para interromper temporariamente, use Pausar na edição.`} confirmLabel={`Excluir ${singular}`} onCancel={() => setDeleting(null)} onConfirm={async () => { await api.deleteHealthItem(kind, deleting.id); setDeleting(null); showToast(`${deleting.name} excluído.`); await refresh(); }} /> : null}
    {form ? <HealthItemForm key={`${kind}:${form.item?.id ?? 'new'}`} kind={kind} initial={form.item} onClose={() => setForm(null)} onDelete={form.item ? () => { const item = form.item!; setForm(null); setDeleting(item); } : undefined} onSave={async (input, active) => {
      if (form.item) await api.updateHealthItem(kind, form.item.id, { ...input, active });
      else await api.createHealthItem(kind, input);
      setForm(null);
      showToast(form.item ? 'Alterações salvas.' : `${medication ? 'Medicamento cadastrado' : 'Suplemento cadastrado'}.`);
      await refresh();
    }} /> : null}
    {retroactive ? <RetroactiveHealthModal kind={kind} onClose={()=>setRetroactive(false)} onUpdated={refresh}/> : null}
    {register ? <HealthTodayModal key={`${kind}:${date}`} kind={kind} daily={routine.daily} date={date} now={now} loading={routine.loading} error={routine.error} onlyItemId={register.id} initialSection={register.section} onClose={() => setRegister(null)} onUpdated={routine.refresh} /> : null}
  </SafeAreaView>;
}

const styles = (c: AppPalette) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  frame: { flex: 1, minHeight: 0, paddingHorizontal: 20, maxWidth: 720, width: '100%', alignSelf: 'center', paddingBottom: 12 },
  content: { paddingBottom: 12 },
  headerContent: { gap: 10, paddingTop: 10, marginBottom: 10 },
  retry: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 9, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 },
  title: { fontSize: 29, fontWeight: '800', letterSpacing: -.6, color: c.text },
  subtitle: { color: c.textMuted, fontSize: 12, marginTop: 2 },
  addTop: { minHeight: 44, justifyContent: 'center', backgroundColor: c.primary, borderRadius: 16, paddingHorizontal: 16 },
  addTopText: { color: c.onPrimary, fontSize: 12, fontWeight: '800' },
  summary: { gap: 8, paddingVertical: 14, paddingHorizontal: 16, backgroundColor: c.primaryStrong, borderRadius: Radius.xl },
  summaryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  summaryLabel: { ...Type.caption, letterSpacing: .5, textTransform: 'uppercase', color: c.heroMuted, fontWeight: '700' },
  total: { ...Type.headline, color: c.onHero, fontWeight: '800' },
  summaryMuted: { ...Type.label, color: c.heroMuted },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  // Dim rail under the fill: an empty day must not look like a full bar.
  trackBase: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.heroMuted, opacity: .25 },
  fill: { height: '100%', borderRadius: 4, backgroundColor: c.heroTint },
  period: { gap: 6 },
  periodTitle: { ...Type.caption, color: c.textMuted, fontWeight: '700', letterSpacing: .4, textTransform: 'uppercase', marginTop: 4 },
  pastLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  register: { width: 44, height: 44, borderRadius: Radius.lg, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  listTitle: { color: c.text, fontSize: 19, fontWeight: '800' },
  listSubtitle: { color: c.textMuted, fontSize: 12, marginTop: 2 },
  addText: { color: c.onPrimary, fontWeight: '800', fontSize: 12 },
  search: { color: c.text, paddingHorizontal: 14, paddingVertical: 13, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  filter: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 20 },
  filterSelected: { backgroundColor: c.primarySoft },
  filterText: { fontSize: 12, color: c.textMuted, fontWeight: '700' },
  filterTextSelected: { color: c.link },
  resultCount: { marginLeft: 'auto', fontSize: 12, color: c.textMuted },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 10, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 20 },
  itemBody: { flex: 1, gap: 3 },
  itemName: { color: c.text, fontWeight: '800', fontSize: 15 },
  itemDose: { fontSize: 12, color: c.textMuted },
  itemTimes: { fontSize: 12, color: c.textMuted },
  itemStatus: { fontSize: 12, color: c.success },
  paused: { color: c.warning, fontSize: 12 },
  offToday: { color: c.textMuted, fontSize: 12 },
  empty: { paddingVertical: 30, gap: 12 },
  emptyIcon: { width: 50, height: 50, borderRadius: 16, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: c.text, fontSize: 18, fontWeight: '800' },
  muted: { color: c.textMuted, fontSize: 12, lineHeight: 19 },
  emptyButton: { minHeight: 44, justifyContent: 'center', backgroundColor: c.primary, alignSelf: 'flex-start', paddingHorizontal: 14, borderRadius: 16 },
  errorBox: { backgroundColor: c.dangerSoft, padding: 14, borderRadius: 16, gap: 10 },
  errorText: { color: c.danger, fontSize: 13 },
  link: { color: c.link, fontWeight: '700' },
});
