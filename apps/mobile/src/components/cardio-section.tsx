import { FormScrollView as ScrollView } from '@/components/form-scroll-view';
import { SheetModal } from '@/components/bottom-sheet';
import { SceneThumb } from '@/components/scene';
import { FormInput as TextInput } from '@/components/form-input';
import { useAuth } from '@/auth/auth-context';
import { InformationModal } from '@/components/information-modal';
import { CardShadow, type AppPalette } from '@/constants/theme';
import { confirmAction, showToast } from '@/components/app-dialog';
import { formatRelativeDay, localDate } from '@/utils/dates';
import { DayStrip } from '@/components/day-strip';
import { useLoadMore } from '@/hooks/use-load-more';
import { LoadMore } from '@/components/load-more';
import { useAppTheme } from '@/theme/theme-provider';
import { formatIntegerInput, formatWeightInput, formatWeightValue } from '@/utils/input-format';
import MaterialCommunityIcons from '@/components/icon';
import { BODY_WEIGHT_MAX_KG, BODY_WEIGHT_MIN_KG, type CardioActivity, type CardioIntensity, type CardioSession, type CardioSessionInput, type CardioSessionUpdate } from '@fit/contracts';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '@/components/pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShareActivityModal } from '@/components/share-activity-modal';

const activities: { value: CardioActivity; label: string; icon: 'walk'|'run'|'bike'|'stairs'|'bike-fast' }[] = [
  { value:'walking',label:'Caminhada',icon:'walk' },
  { value:'running',label:'Corrida',icon:'run' },
  { value:'cycling',label:'Bicicleta',icon:'bike' },
  { value:'stairs',label:'Escada',icon:'stairs' },
  { value:'spinning',label:'Spinning',icon:'bike-fast' },
];
const intensities: { value: CardioIntensity; label: string; hint: string }[] = [
  { value:'light',label:'Leve',hint:'Ritmo confortável' },
  { value:'moderate',label:'Moderada',hint:'Respiração mais rápida' },
  { value:'intense',label:'Intensa',hint:'Esforço difícil de sustentar' },
];
const activityLabel = (value: CardioActivity | null) => activities.find(item=>item.value===value)?.label ?? 'Cardio';
const intensityLabel = (value: CardioIntensity | null) => intensities.find(item=>item.value===value)?.label ?? '';

const sessionTitle = (item: CardioSession) => `${item.mode==='manual'?'Valor informado':activityLabel(item.activity)}${item.intensity?` · ${intensityLabel(item.intensity)}`:''}`;

/** One recorded session: tapping it opens the edit form; the trash icon asks before deleting. */
function CardioRow({ item, first, dayLabel, onEdit, onRemove }: { item: CardioSession; first?: boolean; dayLabel?: string; onEdit(item: CardioSession): void; onRemove(item: CardioSession): void }) {
  const { colors:c }=useAppTheme(); const s=styles(c);
  const spoken=`${dayLabel?`de ${dayLabel}: `:''}${sessionTitle(item).replace(' · ',', ')}, ${item.calories} kcal`;
  return <View style={[s.row,!first&&s.rowBorder]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Editar cardio ${spoken}`} onPress={()=>onEdit(item)} style={s.rowMain}>
      <View style={s.rowIcon}><MaterialCommunityIcons name={item.mode==='manual'?'watch-variant':'run-fast'} size={20} color={c.link}/></View>
      <View style={s.flex}><Text style={s.rowTitle}>{sessionTitle(item)}</Text><Text style={s.rowMeta}>{[item.durationMinutes&&`${item.durationMinutes} min`,item.mode==='manual'&&item.source].filter(Boolean).join(' · ')}</Text></View>
      <View style={s.rowCalories}><Text style={s.kcal}>{item.calories}</Text><Text style={s.kcalUnit}>kcal</Text></View>
      <MaterialCommunityIcons name="pencil-outline" size={18} color={c.textMuted}/>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={`Excluir cardio ${spoken}`} onPress={()=>onRemove(item)} style={s.iconButton}><MaterialCommunityIcons name="trash-can-outline" size={20} color={c.textMuted}/></Pressable>
  </View>;
}

const infoParagraphs = [
  'Em “Calcular estimativa”, você informa atividade, intensidade, duração e peso, e a Orami calcula um gasto médio para a sessão, com base em tabelas de referência de atividades físicas.',
  'A estimativa não é uma medição individual. Inclinação, resistência, velocidade, condicionamento e diferenças do organismo podem aumentar ou reduzir o gasto real.',
  'Se você já tem o valor de um relógio, aplicativo ou equipamento, escolha “Informar calorias” e diga se ele é o total da sessão (inclui o gasto em repouso) ou só as calorias ativas. Não registre a mesma sessão duas vezes. Se você ajustar o gasto do dia em Nutrição, os cardios não são somados de novo.',
] as const;
const infoDetails = [
  'A estimativa usa valores MET do Compêndio de Atividades Físicas (2024): calorias = MET × peso (kg) × duração (min) ÷ 60. MET compara o esforço da atividade com o gasto em repouso.',
  'No balanço do dia, descontamos 1 MET de repouso de cada sessão estimada, porque o repouso já está na base diária. Nos valores informados como calorias totais, também descontamos o repouso do período; calorias ativas entram inteiras.',
] as const;

export function CardioSection({ date: initialDate, title = 'Cardio de hoje', compact = false, onChanged }: { date: string; title?: string; compact?: boolean; onChanged?(): void }) {
  const { colors:c }=useAppTheme(); const s=styles(c); const { api }=useAuth();
  // The full section can move to earlier days; the compact Home row always shows the given day.
  const [picked,setPicked]=useState<string|null>(null); const date=compact?initialDate:picked??initialDate; const isToday=date===localDate();
  const [editing,setEditing]=useState<CardioSession|null>(null);
  const [sessions,setSessions]=useState<CardioSession[]>([]); const [weight,setWeight]=useState<number|null>(null);
  const [loading,setLoading]=useState(true); const [error,setError]=useState(''); const [formOpen,setFormOpen]=useState(false); const [infoOpen,setInfoOpen]=useState(false);
  const[shareActivity,setShareActivity]=useState<{eventType:'cardio_completed';sourceType:'cardio_session';sourceId:string}|null>(null);
  const load=useCallback(async()=>{setError('');try{const[nextSessions,measurements]=await Promise.all([api.listCardioSessions(date),api.getBodyMeasurementsPage({page:1,pageSize:1})]);setSessions(nextSessions);setWeight(measurements.latestWeights?.[0]?.weightKg??null)}catch{setError('Não foi possível carregar o cardio.')}finally{setLoading(false)}},[api,date]);
  useFocusEffect(useCallback(()=>{void load()},[load]));
  const totals=useMemo(()=>sessions.reduce((sum,item)=>({calories:sum.calories+item.calories,minutes:sum.minutes+(item.durationMinutes??0)}),{calories:0,minutes:0}),[sessions]);
  const[historyVersion,setHistoryVersion]=useState(0);const changed=()=>{onChanged?.();setHistoryVersion(value=>value+1)};
  const changeDay=(next:string)=>{if(next===date)return;setSessions([]);setLoading(true);setPicked(next===initialDate?null:next)};
  const remove=async(item:CardioSession)=>{if(!(await confirmAction({title:'Excluir este cardio?',message:'O registro será removido do seu histórico e do balanço do dia.',confirmLabel:'Excluir cardio',destructive:true})))return;try{await api.deleteCardioSession(item.id);showToast('Cardio excluído.');changed();await load()}catch{showToast('Não foi possível excluir o cardio. Confira a conexão e tente novamente.','error')}};

  if(compact)return <>
    <View style={s.compactCardio}>
      <View style={s.compactIcon}><MaterialCommunityIcons name="heart-pulse" size={21} color={c.accent}/></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Gerenciar cardio" onPress={()=>router.push({pathname:'/workouts',params:{section:'cardio'}})} style={s.flex}>
        <Text style={s.compactTitle}>Cardio hoje</Text>
        <Text style={s.compactMeta}>{loading?'Atualizando…':error?'Não foi possível carregar':sessions.length?`${totals.minutes} min · ${totals.calories} kcal · ${sessions.length} ${sessions.length===1?'registro':'registros'}`:'Nenhum registro · toque para gerenciar'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Entender estimativas de cardio" hitSlop={6} onPress={()=>setInfoOpen(true)} style={s.compactInfo}><MaterialCommunityIcons name="information-outline" size={18} color={c.heroMuted}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Adicionar cardio" hitSlop={4} onPress={()=>setFormOpen(true)} style={s.compactAdd}><MaterialCommunityIcons name="plus" size={20} color={c.primaryStrong}/></Pressable>
    </View>
    {formOpen?<CardioForm date={date} latestWeight={weight} onClose={()=>setFormOpen(false)} onSaved={async created=>{onChanged?.();setFormOpen(false);showToast('Cardio registrado.');setShareActivity({eventType:'cardio_completed',sourceType:'cardio_session',sourceId:created.id});await load()}}/>:null}
    {infoOpen?<InformationModal title="Como estimamos o gasto" paragraphs={infoParagraphs} details={infoDetails} onClose={()=>setInfoOpen(false)}/>:null}
    <ShareActivityModal auto activity={shareActivity} onClose={()=>setShareActivity(null)}/>
  </>;

  return <View style={s.section}>
    <View style={s.heading}><View style={s.flex}><Text style={s.title}>{isToday?title:'Cardio do dia'}</Text><Text style={s.subtitle}>Toque num registro para corrigir</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Entender estimativas de cardio" onPress={()=>setInfoOpen(true)} style={s.info}><MaterialCommunityIcons name="information-outline" size={20} color={c.link}/></Pressable></View>
    <DayStrip date={date} onChange={changeDay}/>
    <View style={[s.card,CardShadow]}>
      <View style={s.summary}>
        <View style={s.summaryIcon}><MaterialCommunityIcons name="heart-pulse" size={25} color={c.link}/></View>
        <View style={s.summaryMetric}><Text style={s.summaryValue}>{totals.minutes}</Text><Text style={s.summaryLabel}>minutos</Text></View>
        <View style={s.summaryDivider}/>
        <View style={s.summaryMetric}><Text style={s.summaryValue}>{totals.calories}</Text><Text style={s.summaryLabel}>kcal</Text></View>
        <Pressable accessibilityRole="button" onPress={()=>setFormOpen(true)} style={s.add}><MaterialCommunityIcons name="plus" size={21} color={c.onPrimary}/><Text style={s.addText}>Adicionar</Text></Pressable>
      </View>
      {error?<View accessibilityRole="alert" style={s.errorBox}><Text style={s.error}>{error}</Text><Pressable accessibilityRole="button" onPress={()=>void load()} style={s.retry}><Text style={s.link}>Tentar novamente</Text></Pressable></View>:null}
      {loading?<ActivityIndicator color={c.link} style={s.loading}/>:sessions.length?<View style={s.list}>{sessions.map((item,index)=><CardioRow key={item.id} item={item} first={index===0} onEdit={setEditing} onRemove={item=>void remove(item)}/>)}</View>:<View style={s.empty}><SceneThumb scene="thumbCardio" size={72}/><Text style={s.emptyTitle}>{isToday?'Nenhum cardio registrado':'Nenhum cardio neste dia'}</Text><Text style={s.emptyText}>{isToday?'Adicione uma sessão para estimar o gasto ou informar o valor de outro dispositivo.':'Esqueceu de registrar? Adicione a sessão neste dia.'}</Text></View>}
      <View style={s.notice}><MaterialCommunityIcons name="calculator-variant-outline" size={17} color={c.warning}/><Text style={s.noticeText}>Calorias estimadas são médias. Relógios e equipamentos também podem variar.</Text></View>
    </View>
    <CardioHistory key={historyVersion} excludeDate={date} onEdit={setEditing} onRemove={remove}/>
    {formOpen?<CardioForm date={date} latestWeight={weight} onClose={()=>setFormOpen(false)} onSaved={async created=>{changed();setFormOpen(false);showToast(isToday?'Cardio registrado.':`Cardio registrado em ${formatRelativeDay(date).toLocaleLowerCase('pt-BR')}.`);if(isToday)setShareActivity({eventType:'cardio_completed',sourceType:'cardio_session',sourceId:created.id});await load()}}/>:null}
    {editing?<CardioForm date={editing.date} editing={editing} latestWeight={weight} onClose={()=>setEditing(null)} onSaved={async()=>{changed();setEditing(null);showToast('Cardio atualizado.');await load()}}/>:null}
    {infoOpen?<InformationModal title="Como funciona o cardio" paragraphs={infoParagraphs} details={infoDetails} onClose={()=>setInfoOpen(false)}/>:null}
    <ShareActivityModal auto activity={shareActivity} onClose={()=>setShareActivity(null)}/>
  </View>;
}

/** Earlier sessions, grouped by day; today's sessions stay in the card above. */
function CardioHistory({excludeDate,onEdit,onRemove}:{excludeDate:string;onEdit(item:CardioSession):void;onRemove(item:CardioSession):Promise<void>}){
  const{colors:c}=useAppTheme();const s=styles(c);const{api}=useAuth();
  const loadPage=useCallback((page:number)=>api.getCardioSessionsPage({page,pageSize:20}),[api]);
  const history=useLoadMore(loadPage);
  const past=history.items.filter(item=>item.date!==excludeDate);
  const days=past.reduce<{date:string;items:CardioSession[]}[]>((groups,item)=>{const last=groups[groups.length-1];if(last?.date===item.date)last.items.push(item);else groups.push({date:item.date,items:[item]});return groups},[]);
  if(!history.loading&&!history.error&&!past.length)return null;
  return <View style={s.historySection}>
    <View><Text style={s.title}>Histórico</Text><Text style={s.subtitle}>Outros dias, do mais recente ao mais antigo</Text></View>
    {history.loading&&!past.length?<ActivityIndicator color={c.link} style={s.loading}/>:null}
    {history.error&&!past.length?<View accessibilityRole="alert" style={s.errorBox}><Text style={s.error}>{history.error}</Text><Pressable accessibilityRole="button" onPress={()=>void history.reload()} style={s.retry}><Text style={s.link}>Tentar novamente</Text></Pressable></View>:null}
    {days.map(day=><View key={day.date} style={[s.card,CardShadow]}>
      <View style={s.dayHeader}><Text accessibilityRole="header" style={s.dayTitle}>{formatRelativeDay(day.date)}</Text><Text style={s.dayTotal}>{day.items.reduce((sum,item)=>sum+(item.durationMinutes??0),0)} min · {day.items.reduce((sum,item)=>sum+item.calories,0)} kcal</Text></View>
      {day.items.map(item=><View key={item.id} style={s.historyRow}><CardioRow first item={item} dayLabel={formatRelativeDay(item.date).toLocaleLowerCase('pt-BR')} onEdit={onEdit} onRemove={item=>void onRemove(item)}/></View>)}
    </View>)}
    <LoadMore shown={history.items.length} total={history.total} hasMore={history.hasMore} loading={history.loadingMore} error={history.items.length?history.error:''} onPress={()=>void history.loadMore()} noun="registros"/>
  </View>;
}

function CardioForm({date,editing,latestWeight,onClose,onSaved}:{date:string;editing?:CardioSession;latestWeight:number|null;onClose():void;onSaved(saved:CardioSession):Promise<void>}) {
  const{colors:c}=useAppTheme();const s=formStyles(c);const{api}=useAuth();
  const[mode,setMode]=useState<'estimated'|'manual'>(editing?.mode??'estimated');const[activity,setActivity]=useState<CardioActivity>(editing?.activity??'walking');const[intensity,setIntensity]=useState<CardioIntensity>(editing?.intensity??'moderate');
  // Manual values: the API treats calories with a duration as the session total (rest is discounted) and without one as active calories.
  const[caloriesKind,setCaloriesKind]=useState<'total'|'active'>(editing?.mode==='manual'&&editing.durationMinutes==null?'active':'total');
  const[duration,setDuration]=useState(editing?.durationMinutes!=null?String(editing.durationMinutes):'30');const[weight,setWeight]=useState(formatWeightValue(editing?.weightKg??latestWeight));const[calories,setCalories]=useState(editing?.mode==='manual'?String(editing.calories):'');const[source,setSource]=useState(editing?.source??'');
  const[saving,setSaving]=useState(false);const[error,setError]=useState('');
  const submit=async()=>{setError('');const durationNumber=Number(duration);let input:CardioSessionInput;if(mode==='estimated'){const weightNumber=Number(weight.replace(',','.'));if(!durationNumber||!weightNumber){setError(!durationNumber?'Informe a duração em minutos para calcular.':'Informe seu peso em kg para calcular.');return}if(weightNumber<BODY_WEIGHT_MIN_KG||weightNumber>BODY_WEIGHT_MAX_KG){setError(`Confira o peso: informe um valor entre ${BODY_WEIGHT_MIN_KG} e ${BODY_WEIGHT_MAX_KG} kg, por exemplo 80 ou 80,5.`);return}input={date,mode,activity,intensity,durationMinutes:durationNumber,weightKg:weightNumber}}else{const caloriesNumber=Number(calories);if(!caloriesNumber){setError('Informe as calorias da sessão.');return}if(source.trim().length<2){setError('Informe a fonte do valor, por exemplo o nome do relógio ou aplicativo.');return}if(caloriesKind==='total'&&!durationNumber){setError('Para calorias totais, informe a duração: ela é usada para descontar o gasto em repouso.');return}input={date,mode,calories:caloriesNumber,durationMinutes:caloriesKind==='total'?durationNumber:null,source:source.trim()}}setSaving(true);try{let saved:CardioSession;if(editing){const{date:_,...changes}=input;saved=await api.updateCardioSession(editing.id,changes as CardioSessionUpdate)}else saved=await api.createCardioSession(input);await onSaved(saved)}catch(value){setError(value instanceof Error&&value.message?value.message:'Não foi possível salvar o cardio. Confira a conexão e tente novamente.')}finally{setSaving(false)}};
  return <SheetModal onClose={()=>{if(!saving)onClose()}} backdropDisabled backdropLabel="Fechar cardio"><SafeAreaView style={s.sheet} edges={['bottom']}><View style={s.header}><View><Text accessibilityRole="header" style={s.title}>{editing?'Editar cardio':'Adicionar cardio'}</Text><Text style={s.subtitle}>Registro de {formatRelativeDay(date).toLocaleLowerCase('pt-BR')}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Fechar" disabled={saving} onPress={onClose} style={s.close}><MaterialCommunityIcons name="close" size={21} color={c.textMuted}/></Pressable></View><ScrollView keyboardLayout="layout" keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
    <View accessibilityRole="radiogroup" style={s.tabs}><Pressable accessibilityRole="radio" aria-checked={mode==='estimated'} onPress={()=>setMode('estimated')} style={[s.tab,mode==='estimated'&&s.tabActive]}><MaterialCommunityIcons name="calculator-variant-outline" size={18} color={mode==='estimated'?c.onPrimary:c.link}/><Text style={[s.tabText,mode==='estimated'&&s.tabTextActive]}>Calcular estimativa</Text></Pressable><Pressable accessibilityRole="radio" aria-checked={mode==='manual'} onPress={()=>setMode('manual')} style={[s.tab,mode==='manual'&&s.tabActive]}><MaterialCommunityIcons name="watch-variant" size={18} color={mode==='manual'?c.onPrimary:c.link}/><Text style={[s.tabText,mode==='manual'&&s.tabTextActive]}>Informar calorias</Text></Pressable></View>
    {mode==='estimated'?<>
      {!latestWeight&&!editing?.weightKg?<View style={s.warning}><MaterialCommunityIcons name="alert-circle-outline" size={19} color={c.warning}/><View style={s.flex}><Text style={s.warningTitle}>Peso não encontrado</Text><Text style={s.warningText}>Informe seu peso abaixo. Se registrá-lo em Corpo e medidas, ele será preenchido automaticamente nas próximas vezes.</Text><Pressable accessibilityRole="button" onPress={()=>{onClose();router.push('/body-measurements')}} style={s.inlineLink}><Text style={s.link}>Ir para Corpo e medidas</Text></Pressable></View></View>:null}
      <FieldLabel text="Tipo de cardio"/><View accessibilityRole="radiogroup" style={s.activities}>{activities.map(item=><Pressable accessibilityRole="radio" aria-checked={activity===item.value} key={item.value} onPress={()=>setActivity(item.value)} style={[s.activity,activity===item.value&&s.activityActive]}><MaterialCommunityIcons name={item.icon} size={21} color={activity===item.value?c.link:c.textMuted}/><Text style={[s.activityText,activity===item.value&&s.activityTextActive]}>{item.label}</Text></Pressable>)}</View>
      <FieldLabel text="Intensidade"/><View accessibilityRole="radiogroup" style={s.intensities}>{intensities.map(item=><Pressable accessibilityRole="radio" aria-checked={intensity===item.value} key={item.value} onPress={()=>setIntensity(item.value)} style={[s.intensity,intensity===item.value&&s.intensityActive]}><Text style={[s.intensityText,intensity===item.value&&s.intensityTextActive]}>{item.label}</Text><Text style={s.intensityHint}>{item.hint}</Text></Pressable>)}</View>
      <View style={s.twoColumns}><View style={s.flex}><FieldLabel text="Duração (min)"/><TextInput accessibilityLabel="Duração em minutos" value={duration} onChangeText={value=>setDuration(formatIntegerInput(value,3))} keyboardType="number-pad" placeholder="Ex.: 30" placeholderTextColor={c.textMuted} style={s.input}/></View><View style={s.flex}><FieldLabel text="Peso (kg)"/><TextInput accessibilityLabel="Peso em kg" value={weight} onChangeText={value=>setWeight(formatWeightInput(value))} keyboardType="decimal-pad" placeholder="Ex.: 81,20" placeholderTextColor={c.textMuted} style={s.input}/></View></View>
      <View style={s.explainer}><MaterialCommunityIcons name="information-outline" size={18} color={c.link}/><Text style={s.explainerText}>Escolha a intensidade pelo esforço que você sentiu. O resultado é uma média calculada com atividade, intensidade, peso e duração.</Text></View>
    </>:<>
      <FieldLabel text="Calorias gastas"/><TextInput accessibilityLabel="Calorias gastas em kcal" value={calories} onChangeText={value=>setCalories(formatIntegerInput(value,5))} keyboardType="number-pad" placeholder="Ex.: 320 kcal" placeholderTextColor={c.textMuted} style={s.input}/>
      <FieldLabel text="O valor informado é"/><View accessibilityRole="radiogroup" style={s.intensities}>{([['total','Calorias totais (inclui repouso)','Como a maioria dos relógios mostra o “total”. Informe a duração para descontarmos o repouso.'],['active','Calorias ativas','Só o gasto além do repouso. Entra inteiro no balanço do dia.']] as const).map(([value,label,hint])=><Pressable key={value} accessibilityRole="radio" aria-checked={caloriesKind===value} onPress={()=>setCaloriesKind(value)} style={[s.intensity,caloriesKind===value&&s.intensityActive]}><Text style={[s.intensityText,caloriesKind===value&&s.intensityTextActive]}>{label}</Text><Text style={s.intensityHint}>{hint}</Text></Pressable>)}</View>
      {caloriesKind==='total'?<><FieldLabel text="Duração (min)"/><TextInput accessibilityLabel="Duração em minutos" value={duration} onChangeText={value=>setDuration(formatIntegerInput(value,3))} keyboardType="number-pad" placeholder="Ex.: 45" placeholderTextColor={c.textMuted} style={s.input}/></>:<Text style={s.explainerText}>Para calorias ativas, a duração não é registrada.</Text>}
      <FieldLabel text="Fonte"/><TextInput accessibilityLabel="Fonte do valor" value={source} onChangeText={setSource} maxLength={120} placeholder="Ex.: Apple Watch, Garmin ou esteira" placeholderTextColor={c.textMuted} style={s.input}/>
      <View style={s.explainer}><MaterialCommunityIcons name="watch-variant" size={18} color={c.link}/><Text style={s.explainerText}>Não registre a mesma sessão de novo, nem também como estimativa.</Text></View>
    </>}
    {error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
    <Pressable accessibilityRole="button" disabled={saving} onPress={()=>void submit()} style={[s.submit,saving&&s.disabled]}>{saving?<ActivityIndicator color={c.onPrimary}/>:<><Text style={s.submitText}>{editing?(mode==='estimated'?'Salvar e recalcular':'Salvar alterações'):mode==='estimated'?'Salvar e calcular':'Salvar valor informado'}</Text><MaterialCommunityIcons name="check" size={20} color={c.onPrimary}/></>}</Pressable>
  </ScrollView></SafeAreaView></SheetModal>;
}

function FieldLabel({text}:{text:string}){const{colors:c}=useAppTheme();return <Text style={{fontSize:12,fontWeight:'800',color:c.text}}>{text}</Text>}

const styles=(c:AppPalette)=>StyleSheet.create({historySection:{gap:10,marginTop:6},dayHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingHorizontal:15,paddingVertical:12},dayTitle:{color:c.text,fontSize:15,fontWeight:'800'},dayTotal:{color:c.textMuted,fontSize:12,fontWeight:'700'},section:{gap:10},heading:{flexDirection:'row',alignItems:'center',gap:10},flex:{flex:1,minWidth:0},title:{fontSize:20,fontWeight: '800',letterSpacing:-.4,color:c.text},subtitle:{fontSize: 12,color:c.textMuted,marginTop:2},info:{width:44,height:44,borderRadius: 16,backgroundColor:c.surfaceSoft,alignItems:'center',justifyContent:'center'},card:{backgroundColor:c.surface,borderWidth:1,borderColor:c.border,borderRadius: 24,overflow:'hidden'},summary:{padding:15,flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:10},summaryIcon:{width:43,height:43,borderRadius: 16,backgroundColor:c.primarySoft,alignItems:'center',justifyContent:'center'},summaryMetric:{alignItems:'flex-start'},summaryValue:{fontSize:21,fontWeight: '800',color:c.text},summaryLabel:{fontSize: 12,fontWeight:'700',color:c.textMuted},summaryDivider:{height:30,width:1,backgroundColor:c.border},add:{marginLeft:'auto',minHeight:44,backgroundColor:c.primary,borderRadius: 16,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:4},addText:{fontSize: 12,fontWeight: '800',color:c.onPrimary},loading:{paddingVertical:18},list:{borderTopWidth:1,borderTopColor:c.border,paddingHorizontal:15},row:{minHeight:67,flexDirection:'row',alignItems:'center',gap:4},rowMain:{flex:1,minWidth:0,minHeight:66,flexDirection:'row',alignItems:'center',gap:10},historyRow:{borderTopWidth:1,borderTopColor:c.border,paddingHorizontal:15},rowBorder:{borderTopWidth:1,borderTopColor:c.border},rowIcon:{width:36,height:36,borderRadius:12,backgroundColor:c.surfaceSoft,alignItems:'center',justifyContent:'center'},rowTitle:{fontSize:13,fontWeight:'800',color:c.text},rowMeta:{fontSize: 12,color:c.textMuted,marginTop:2},rowCalories:{alignItems:'flex-end'},iconButton:{width:44,height:44,alignItems:'center',justifyContent:'center',marginRight:-10},kcal:{fontSize:16,fontWeight: '800',color:c.text},kcalUnit:{fontSize: 12,color:c.textMuted},empty:{borderTopWidth:1,borderTopColor:c.border,padding:17,alignItems:'center',gap:6},emptyTitle:{fontSize:13,fontWeight:'800',color:c.text},emptyText:{fontSize: 12,lineHeight:16,textAlign:'center',color:c.textMuted,marginTop:4},notice:{flexDirection:'row',alignItems:'flex-start',gap:7,backgroundColor:c.warningSoft,paddingHorizontal:15,paddingVertical:11},noticeText:{flex:1,fontSize: 12,lineHeight:15,color:c.warning},errorBox:{marginHorizontal:15,marginBottom:10,paddingHorizontal:10,borderRadius: 12,backgroundColor:c.dangerSoft,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},error:{color:c.danger,fontSize: 12,flex:1},retry:{minHeight:44,justifyContent:'center'},link:{color:c.link,fontSize: 12,fontWeight: '800'},compactCardio:{minHeight:60,flexDirection:'row',alignItems:'center',gap:9,paddingTop:12,borderTopWidth:1,borderTopColor:'rgba(255,255,255,.13)'},compactIcon:{width:36,height:36,borderRadius:12,backgroundColor:'rgba(255,255,255,.09)',alignItems:'center',justifyContent:'center'},compactTitle:{fontSize:12,fontWeight: '800',color:c.onPrimary},compactMeta:{fontSize: 12,color:c.heroMuted,marginTop:2},compactInfo:{width:32,height:32,alignItems:'center',justifyContent:'center'},compactAdd:{width:36,height:36,borderRadius:12,backgroundColor:c.onPrimary,alignItems:'center',justifyContent:'center'}});

const formStyles=(c:AppPalette)=>StyleSheet.create({sheet:{maxHeight:'92%',backgroundColor:c.surface,borderTopLeftRadius:28,borderTopRightRadius:28,overflow:'hidden'},
  header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:20,paddingVertical:17,borderBottomWidth:1,borderBottomColor:c.border},title:{fontSize:21,fontWeight: '800',color:c.text},subtitle:{fontSize: 12,color:c.textMuted,marginTop:2},close:{width:44,height:44,borderRadius: 16,backgroundColor:c.surfaceSoft,alignItems:'center',justifyContent:'center'},
  content:{padding:20,paddingBottom:34,gap:12},flex:{flex:1,minWidth:0},tabs:{flexDirection:'row',backgroundColor:c.surfaceSoft,borderRadius: 16,padding:4,gap:4},tab:{flex:1,minHeight:48,borderRadius:12,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:6,paddingHorizontal:7},tabActive:{backgroundColor:c.primary},tabText:{fontSize: 12,fontWeight:'800',color:c.link,textAlign:'center'},tabTextActive:{color:c.onPrimary},
  warning:{backgroundColor:c.warningSoft,borderRadius: 16,padding:13,flexDirection:'row',alignItems:'flex-start',gap:10},warningTitle:{fontSize:13,fontWeight: '800',color:c.text},warningText:{fontSize: 12,lineHeight:16,color:c.textMuted,marginTop:3},link:{fontSize: 12,fontWeight: '800',color:c.link},inlineLink:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'},
  activities:{flexDirection:'row',flexWrap:'wrap',gap:8},activity:{width:'31%',minWidth:92,borderWidth:1,borderColor:c.border,borderRadius: 16,paddingVertical:11,paddingHorizontal:7,alignItems:'center',gap:5,backgroundColor:c.surface},activityActive:{borderColor:c.primary,backgroundColor:c.primarySoft},activityText:{fontSize: 12,fontWeight:'800',color:c.textMuted},activityTextActive:{color:c.link},
  intensities:{gap:7},intensity:{borderWidth:1,borderColor:c.border,borderRadius: 16,paddingHorizontal:13,paddingVertical:10},intensityActive:{borderColor:c.primary,backgroundColor:c.primarySoft},intensityText:{fontSize:12,fontWeight: '800',color:c.text},intensityTextActive:{color:c.link},intensityHint:{fontSize: 12,color:c.textMuted,marginTop:2},
  twoColumns:{flexDirection:'row',gap:10},input:{minHeight:50,borderWidth:1,borderColor:c.border,borderRadius: 16,paddingHorizontal:13,color:c.text,backgroundColor:c.surface,fontSize:14,marginTop:6},explainer:{flexDirection:'row',alignItems:'flex-start',gap:8,backgroundColor:c.surfaceSoft,borderRadius: 16,padding:12},explainerText:{flex:1,fontSize: 12,lineHeight:16,color:c.textMuted},
  error:{color:c.danger,fontSize:12,fontWeight:'700',backgroundColor:c.dangerSoft,borderRadius:12,padding:11},submit:{minHeight:52,borderRadius: 16,backgroundColor:c.primary,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8,marginTop:4},submitText:{color:c.onPrimary,fontSize:13,fontWeight: '800'},disabled:{opacity:.6},
});
