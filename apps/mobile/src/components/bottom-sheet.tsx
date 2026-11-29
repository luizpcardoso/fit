import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, PanResponder, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@/components/icon';
import { Pressable } from '@/components/pressable';
import { Radius, Scrim, Type, type AppPalette } from '@/constants/theme';
import { FormScrollView } from '@/components/form-scroll-view';
import { useReduceMotion } from '@/hooks/use-reduce-motion';
import { useAppTheme } from '@/theme/theme-provider';

const native = Platform.OS !== 'web';

/** Opening/closing progress (0 → 1) that keeps the sheet mounted until the closing animation ends. */
function useSheetProgress(visible: boolean, onClosed?: () => void) {
  const reduceMotion = useReduceMotion();
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  const [progress] = useState(() => new Animated.Value(0));
  // Latest onClosed for the animation callback, which outlives the render that started it.
  const closedRef = useRef(onClosed);
  useLayoutEffect(() => { closedRef.current = onClosed; });
  useEffect(() => {
    if (!mounted) return;
    const animation = Animated.timing(progress, { toValue: visible ? 1 : 0, duration: reduceMotion ? 0 : visible ? 240 : 180, useNativeDriver: native });
    animation.start(({ finished }) => { if (finished && !visible) { setMounted(false); closedRef.current?.(); } });
    return () => animation.stop();
  }, [visible, mounted, reduceMotion, progress]);
  return { mounted, progress };
}

/**
 * Animated frame for sheets that draw their own panel: the backdrop fades while the panel slides.
 * Use it instead of `Modal animationType="slide"` with the scrim inside, which slides the scrim as a band.
 * Prefer `BottomSheet`, which also brings the standard header and drag-to-close.
 */
export function SheetModal({ visible = true, onClose, onClosed, children, backdropLabel = 'Fechar painel', backdropDisabled = false, align = 'bottom' }: {
  visible?: boolean; onClose(): void; onClosed?(): void; children: ReactNode; backdropLabel?: string; backdropDisabled?: boolean;
  /** `center` for dialog-like panels. */
  align?: 'bottom' | 'center';
}) {
  const { height } = useWindowDimensions();
  const { mounted, progress } = useSheetProgress(visible, onClosed);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: align === 'center' ? [32, 0] : [height, 0] });
  return <Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
    <View style={frame.root}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: Scrim, opacity: progress }]}/>
      <Pressable accessibilityRole="button" accessibilityLabel={backdropLabel} disabled={backdropDisabled} onPress={onClose} style={StyleSheet.absoluteFill}/>
      <Animated.View pointerEvents="box-none" style={[frame.panel, align === 'center' && frame.center, { opacity: align === 'center' ? progress : 1, transform: [{ translateY }] }]}>{children}</Animated.View>
    </View>
  </Modal>;
}

const frame = StyleSheet.create({
  root: { flex: 1 },
  panel: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end' },
  center: { justifyContent: 'center', padding: 16 },
});

/**
 * The app's bottom sheet: the backdrop fades while the sheet slides, and the handle/header can be dragged down to close.
 * Closing also works by the backdrop, the close button and Android back. Content scrolls inside the sheet.
 * To navigate from a sheet, close it and navigate in `onClosed`, so the sheet never slides over the next screen.
 */
export function BottomSheet({ visible, onClose, onClosed, title, subtitle, children, footer, scroll = true, form = false, testID, backdropLabel = 'Fechar painel', closeLabel = 'Fechar', contentStyle }: {
  visible: boolean; onClose(): void; title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; scroll?: boolean;
  /** Runs after the closing animation, when the sheet is gone. */
  onClosed?(): void;
  /** Sheets with text fields: the content reflows above the keyboard. */
  form?: boolean; testID?: string; backdropLabel?: string; closeLabel?: string; contentStyle?: StyleProp<ViewStyle>;
}) {
  const { colors: c } = useAppTheme(), s = styles(c), { height } = useWindowDimensions();
  // Stays mounted while the closing animation runs.
  const { mounted, progress } = useSheetProgress(visible, onClosed);
  const [drag] = useState(() => new Animated.Value(0));
  useEffect(() => { if (visible) drag.setValue(0); }, [visible, drag]);
  const responder = useMemo(() => {
    const settle = () => Animated.spring(drag, { toValue: 0, speed: 24, bounciness: 4, useNativeDriver: native }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_event, gesture) => drag.setValue(Math.max(0, gesture.dy)),
      // A parent may refuse to close (saving in progress): the sheet always returns to place instead of staying offset.
      onPanResponderRelease: (_event, gesture) => { if (gesture.dy > 90 || gesture.vy > .8) onClose(); settle(); },
      onPanResponderTerminate: settle,
    });
  }, [drag, onClose]);
  const translateY = Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag);
  return <Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
    <View style={s.root}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: Scrim, opacity: progress }]}/>
      <Pressable accessibilityRole="button" accessibilityLabel={backdropLabel} onPress={onClose} style={StyleSheet.absoluteFill}/>
      <Animated.View testID={testID} style={[s.sheet, { transform: [{ translateY }] }]}>
        <SafeAreaView edges={['bottom']} style={s.safe}>
          <View {...responder.panHandlers}>
            <View style={s.handle}/>
            <View style={s.header}>
              <View style={s.heading}>
                <Text accessibilityRole="header" numberOfLines={2} style={s.title}>{title}</Text>
                {subtitle ? <Text numberOfLines={2} style={s.subtitle}>{subtitle}</Text> : null}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onClose} style={s.close}><MaterialCommunityIcons name="close" size={22} color={c.link}/></Pressable>
            </View>
          </View>
          {form ? <FormScrollView keyboardLayout="layout" keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, contentStyle]}>{children}</FormScrollView>
            : scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, contentStyle]}>{children}</ScrollView> : <View style={[s.content, contentStyle]}>{children}</View>}
          {footer}
        </SafeAreaView>
      </Animated.View>
    </View>
  </Modal>;
}

const styles = (c: AppPalette) => StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  // Phone-sized column on tablets and desktop web, the same width for every sheet.
  sheet: { maxHeight: '88%', width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: c.surface, borderTopLeftRadius: Radius.xxl, borderTopRightRadius: Radius.xxl, overflow: 'hidden' },
  safe: { flexShrink: 1 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, alignSelf: 'center', marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 10 },
  heading: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...Type.title, fontWeight: '800', color: c.text },
  subtitle: { ...Type.label, color: c.textMuted },
  close: { width: 44, height: 44, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceSoft },
  content: { padding: 18, paddingTop: 12, gap: 10 },
});
