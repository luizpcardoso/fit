import { useAuth } from '@/auth/auth-context';
import { setHomePreference } from '@/utils/home-preferences';
import { showToast } from '@/components/app-dialog';
import { CardShadow, type AppPalette } from '@/constants/theme';
import { useAppTheme } from '@/theme/theme-provider';
import MaterialCommunityIcons from '@/components/icon';
import { SceneThumb, type SceneName } from '@/components/scene';
import { isWorkoutRunOpen, type HomeShortcut } from '@fit/contracts';
import { useWorkoutRun } from '@/components/workout-run-provider';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/bottom-sheet';

const shortcutOptions:{key:HomeShortcut;label:string;description:string;thumb:SceneName}[]=[
  {key:'mental',label:'Mente',description:'Como você se sente hoje?',thumb:'thumbMind'},
  {key:'workout',label:'Iniciar treino',description:'Abrir sua ficha ativa',thumb:'thumbPlans'},
  {key:'meal',label:'Alimentação',description:'Registrar refeição',thumb:'thumbFood'},
  {key:'cardio',label:'Cardio',description:'Tempo e calorias',thumb:'thumbCardio'},
  {key:'weight',label:'Corpo e medidas',description:'Peso e evolução',thumb:'thumbBody'},
  {key:'medication',label:'Medicamentos',description:'Rotina e tomadas',thumb:'thumbMedication'},
  {key:'supplement',label:'Suplementos',description:'Rotina e tomadas',thumb:'thumbSupplement'},
  {key:'injectable',label:'Injetáveis',description:'Agenda e aplicações',thumb:'thumbInjectable'},
];
const fallback:HomeShortcut[]=['workout','meal','cardio','weight','mental'];
const openShortcut=(key:HomeShortcut)=>{if(key==='mental')router.push('/mental-wellbeing');else if(key==='workout')router.push('/workout-run');else if(key==='meal')router.push({pathname:'/food-tracking',params:{new:'1'}});else if(key==='cardio')router.push({pathname:'/workouts',params:{section:'cardio'}});else if(key==='weight')router.push('/body-measurements');else if(key==='injectable')router.push('/injectables');else router.push({pathname:'/health-routine',params:{kind:key==='medication'?'medication':'supplement'}})};

export function HomeShortcuts(){
  const{colors:c}=useAppTheme();const s=styles(c);const{api}=useAuth();const[items,setItems]=useState<HomeShortcut[]>(fallback);const[loading,setLoading]=useState(true);const[editing,setEditing]=useState(false);const[editorKey,setEditorKey]=useState(0);const[error,setError]=useState('');const{run}=useWorkoutRun();const openRun=run&&isWorkoutRunOpen(run.progress)?run:null;
  const load=useCallback(async()=>{try{setItems((await api.getHomeShortcuts()).items);setError('')}catch{setError('Não foi possível carregar seus atalhos.')}finally{setLoading(false)}},[api]);useFocusEffect(useCallback(()=>{void load()},[load]));
  return <View style={s.section}><View style={s.heading}><View style={s.flex}><Text style={s.sectionTitle}>Meus atalhos</Text><Text style={s.sectionSubtitle}>Acesso rápido ao que você mais usa</Text></View><Pressable accessibilityRole="button" onPress={()=>{setEditorKey(key=>key+1);setEditing(true)}} style={s.edit}><MaterialCommunityIcons name="pencil-outline" size={16} color={c.link}/><Text style={s.editText}>Editar</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Ocultar atalhos do Início" onPress={()=>void setHomePreference('showShortcuts',false).then(()=>showToast('Atalhos ocultos do Início. Você pode reativar em Configurações.','info')).catch(()=>showToast('Não foi possível ocultar agora.','error'))} style={s.edit}><Text style={s.editText}>Ocultar</Text></Pressable></View>
    {loading?<ActivityIndicator color={c.link}/>:<View style={s.shortcutGrid}>{items.map(key=>{const item=shortcutOptions.find(option=>option.key===key)!;return <Pressable accessibilityRole="button" key={key} onPress={()=>openShortcut(key)} style={({pressed})=>[s.shortcut,CardShadow,pressed&&s.pressed]}><SceneThumb scene={item.thumb}/><Text style={s.shortcutLabel}>{key==='workout'&&openRun?`Continuar treino ${openRun.divisionLabel}`:item.label}</Text></Pressable>})}</View>}
    {error?<Text style={s.error}>{error}</Text>:null}<ShortcutEditor key={editorKey} visible={editing} initial={items} onClose={()=>setEditing(false)} onSave={async next=>{const saved=await api.saveHomeShortcuts({items:next});setItems(saved.items);setEditing(false)}}/>
  </View>;
}

export function QuickRegisterSheet({visible,onClose}:{visible:boolean;onClose():void}){
  const{colors:c}=useAppTheme();const s=styles(c);const{run}=useWorkoutRun();const openRun=run&&isWorkoutRunOpen(run.progress)?run:null;
  // The chosen screen opens after the sheet has left, so the sheet never slides over it.
  const chosen=useRef<HomeShortcut|null>(null);
  // A reopened sheet starts without a pending choice.
  useEffect(()=>{if(visible)chosen.current=null},[visible]);
  const choose=(key:HomeShortcut)=>{chosen.current=key;onClose()};
  const openChosen=()=>{const key=chosen.current;chosen.current=null;if(key)openShortcut(key)};
  return <BottomSheet visible={visible} onClose={onClose} onClosed={openChosen} title="Ações rápidas" subtitle="Escolha o que deseja fazer ou acompanhar" backdropLabel="Fechar ações rápidas" contentStyle={s.actionList}>{shortcutOptions.map(item=><Pressable accessibilityRole="button" key={item.key} onPress={()=>choose(item.key)} style={s.action}><SceneThumb scene={item.thumb} size={42}/><View style={s.flex}><Text style={s.actionTitle}>{item.key==='workout'&&openRun?`Continuar treino ${openRun.divisionLabel}`:item.label}</Text><Text style={s.actionDescription}>{item.key==='workout'&&openRun?'Voltar à sessão em andamento':item.description}</Text></View><MaterialCommunityIcons name="chevron-right" size={21} color={c.textMuted}/></Pressable>)}</BottomSheet>;
}

function ShortcutEditor({visible,initial,onClose,onSave}:{visible:boolean;initial:HomeShortcut[];onClose():void;onSave(items:HomeShortcut[]):Promise<void>}){
  const{colors:c}=useAppTheme();const s=styles(c);const[selected,setSelected]=useState(initial);const[saving,setSaving]=useState(false);const[error,setError]=useState('');
  const toggle=(key:HomeShortcut)=>setSelected(current=>current.includes(key)?current.filter(value=>value!==key):current.length<5?[...current,key]:current);
  return <BottomSheet visible={visible} onClose={()=>{if(!saving)onClose()}} title="Editar atalhos" subtitle="Escolha até cinco. A ordem segue sua seleção." backdropLabel="Fechar edição de atalhos" contentStyle={s.editorList}>{shortcutOptions.map(item=>{const checked=selected.includes(item.key);const blocked=!checked&&selected.length>=5;return <Pressable key={item.key} disabled={blocked} accessibilityRole="checkbox" aria-checked={checked} aria-disabled={blocked} onPress={()=>toggle(item.key)} style={[s.editorRow,blocked&&s.blocked]}><SceneThumb scene={item.thumb} size={42}/><View style={s.flex}><Text style={s.actionTitle}>{item.label}</Text><Text style={s.actionDescription}>{item.description}</Text></View><View style={[s.check,checked&&s.checked]}>{checked?<MaterialCommunityIcons name="check" size={16} color={c.white}/>:null}</View></Pressable>})}{error?<Text style={s.error}>{error}</Text>:null}<Pressable accessibilityRole="button" disabled={saving||!selected.length} onPress={async()=>{setSaving(true);setError('');try{await onSave(selected)}catch{setError('Não foi possível salvar os atalhos.')}finally{setSaving(false)}}} style={[s.save,(saving||!selected.length)&&s.blocked]}>{saving?<ActivityIndicator color={c.white}/>:<Text style={s.saveText}>Salvar atalhos</Text>}</Pressable></BottomSheet>;
}

const styles=(c:AppPalette)=>StyleSheet.create({section:{gap:10},heading:{flexDirection:'row',alignItems:'center',gap:12},flex:{flex:1,minWidth:0},sectionTitle:{fontSize:20,fontWeight: '800',letterSpacing:-.4,color:c.text},sectionSubtitle:{fontSize: 12,color:c.textMuted,marginTop:2},edit:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:11,paddingVertical:8,borderRadius:12,backgroundColor:c.surfaceSoft},editText:{fontSize: 12,fontWeight: '800',color:c.link},shortcutGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},shortcut:{width:'48%',flexGrow:1,minWidth:140,minHeight:67,flexDirection:'row',alignItems:'center',gap:9,padding:10,borderRadius: 20,borderWidth:1,borderColor:c.border,backgroundColor:c.surface},pressed:{backgroundColor:c.surfaceSoft,transform:[{scale:.985}]},shortcutLabel:{flex:1,fontSize:12,fontWeight:'800',color:c.text},error:{fontSize: 12,color:c.danger,backgroundColor:c.dangerSoft,padding:10,borderRadius: 12},actionList:{gap:0,paddingTop:4},action:{minHeight:69,flexDirection:'row',alignItems:'center',gap:11,borderBottomWidth:1,borderBottomColor:c.border},actionTitle:{fontSize:14,fontWeight: '800',color:c.text},actionDescription:{fontSize: 12,color:c.textMuted,marginTop:2},editorList:{gap:8},editorRow:{minHeight:68,flexDirection:'row',alignItems:'center',gap:11,borderWidth:1,borderColor:c.border,borderRadius: 16,padding:11},check:{width:24,height:24,borderRadius:8,borderWidth:1,borderColor:c.border,alignItems:'center',justifyContent:'center'},checked:{backgroundColor:c.primary,borderColor:c.primary},blocked:{opacity:.45},save:{minHeight:51,borderRadius: 16,backgroundColor:c.primary,alignItems:'center',justifyContent:'center',marginTop:5},saveText:{color:c.white,fontSize:13,fontWeight: '800'}});
