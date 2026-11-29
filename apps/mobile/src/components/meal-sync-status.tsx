import { Text, View } from 'react-native';
import { Pressable } from './pressable';
import { useMealSync } from './meal-sync-provider';
import { useAppTheme } from '@/theme/theme-provider';
import { Radius, Type } from '@/constants/theme';
import MaterialCommunityIcons from '@/components/icon';

// Records wait in a short batching window even when online, so a pending queue alone is a
// discreet line. The full card only appears when sending failed or the device data has a problem.
export function MealSyncStatus() {
  const state = useMealSync(); const { colors: c } = useAppTheme();
  if (!state.entries.length && !state.error) return null;
  const count = state.entries.length, cancellations = state.entries.filter(e => e.request.cancelled).length, records = count - cancellations;
  const entryError = state.entries.find(entry => entry.error)?.error;
  const title = state.syncing ? 'Enviando refeições…' : count ? cancellations === count ? 'Remoções aguardando envio' : `${records} ${records === 1 ? 'registro aguardando envio' : 'registros aguardando envio'}` : 'Alimentação disponível neste aparelho';
  const action = <Pressable accessibilityRole="button" accessibilityLabel="Sincronizar refeições agora" disabled={state.syncing || !state.ready} aria-disabled={state.syncing || !state.ready} onPress={() => { void (count ? state.sync() : state.refresh()).catch(() => {}); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ ...Type.body, color: c.link, fontWeight: '700' }}>{state.syncing ? 'Enviando…' : count ? 'Enviar agora' : 'Atualizar dados'}</Text></Pressable>;
  if (!state.error && !entryError) return <View testID="meal-sync-status" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
    <MaterialCommunityIcons name={state.syncing ? 'cloud-sync-outline' : 'cloud-upload-outline'} size={18} color={c.textMuted}/>
    <Text accessibilityLiveRegion="polite" style={{ ...Type.caption, color: c.textMuted, flex: 1 }}>{title}</Text>
    {action}
  </View>;
  return <View testID="meal-sync-status" style={{ padding: 14, gap: 8, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, borderRadius: Radius.lg }}>
    <Text accessibilityLiveRegion="polite" style={{ ...Type.body, fontWeight: '700', color: c.text }}>{title}</Text>
    {state.error ? <Text style={{ ...Type.caption, color: c.textMuted }}>{state.error}</Text> : null}
    {entryError ? <Text style={{ ...Type.caption, color: c.danger }}>{entryError}</Text> : null}
    {action}
  </View>;
}
