import { mealCategoryLabel } from '@fit/contracts';
import { formatNumber } from '@/utils/numbers';
import { useShowMore, ShowMore } from '@/components/load-more';
import { SceneThumb, type SceneName } from '@/components/scene';
import { DailyNutritionCard } from '@/components/daily-nutrition-card';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { showToast } from '@/components/app-dialog';
import { FixedScreenHeader } from '@/components/screen-header';
import { DayStrip } from '@/components/day-strip';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { SkeletonCard, SkeletonGroup } from '@/components/skeleton';
import { localDate } from '@/utils/dates';
import { mealClock } from '@/utils/meal-time';
import { tapFeedback } from '@/utils/haptics';
import { useMealSync } from '@/components/meal-sync-provider';
import { MealSyncStatus } from '@/components/meal-sync-status';
import type { QueuedMeal } from '@/utils/meal-sync-core';
import { FavoriteForm, FoodForm, MealForm } from "@/components/nutrition-forms";
import { Radius, Type, type AppPalette } from "@/constants/theme";
import { useAppTheme } from "@/theme/theme-provider";
import type { DailyNutritionSummary, FavoriteMeal, Food, Meal } from "@fit/contracts";
import MaterialCommunityIcons from '@/components/icon';
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const kcal = (value: number) =>
  `${Math.round(value).toLocaleString("pt-BR")} kcal`;
const unitLabel = (unit: Food["servingUnit"]) => (unit === "unit" ? "un" : unit);
const macros = (value: { protein: number; carbs: number; fat: number }) =>
  `P ${formatNumber(value.protein)} g · C ${formatNumber(value.carbs)} g · G ${formatNumber(value.fat)} g`;
const macrosSpoken = (value: { protein: number; carbs: number; fat: number }) =>
  `Proteínas ${formatNumber(value.protein)} g, carboidratos ${formatNumber(value.carbs)} g, gorduras ${formatNumber(value.fat)} g`;
type Section = "meals" | "foods" | "favorites";
const sections: readonly { value: Section; label: string }[] = [
  { value: "meals", label: "Refeições" },
  { value: "foods", label: "Alimentos" },
  { value: "favorites", label: "Favoritas" },
];
const loadError = "Não foi possível carregar. Confira a conexão e tente novamente.";

export default function FoodTracking() {
  const { colors: c } = useAppTheme();
  const s = styles(c);
  const { api, entries, cachedSummary, refresh: refreshLocal } = useMealSync();
  const requestVersion = useRef(0);
  const [summary, setSummary] = useState<DailyNutritionSummary | null>(null);
  const [deleting, setDeleting] = useState<{ title: string; message: string; confirmLabel: string; done: string; action(): Promise<void> } | null>(null);
  const [section, setSection] = useState<Section>("meals");
  // `new=1` opens the meal form straight away (Nutrição and the Home shortcut); `date` keeps the day in view there.
  const params = useLocalSearchParams<{ new?: string; date?: string }>();
  const [date, setDate] = useState(() => params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) && params.date <= localDate() ? params.date : localDate());
  const [foods, setFoods] = useState<Food[] | null>(null);
  const [favorites, setFavorites] = useState<FavoriteMeal[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Each list fails on its own: a missing summary must not hide foods and favorites, and vice versa.
  const [errors, setErrors] = useState<Partial<Record<Section, string>>>({});
  const [foodForm, setFoodForm] = useState<Food | null | undefined>(undefined);
  const [mealForm, setMealForm] = useState<Meal | null | undefined>(() => params.new === '1' ? null : undefined);
  const [favoriteForm, setFavoriteForm] = useState<FavoriteMeal | null>(null);
  const [repeating, setRepeating] = useState("");
  const load = useCallback(
    async () => {
      const version = ++requestVersion.current;
      setLoading(true);
      const [nextSummary, nextFoods, nextFavorites] = await Promise.allSettled([
        api.getNutritionSummary(date),
        api.listFoods(),
        api.listFavoriteMeals(),
      ]);
      if (version !== requestVersion.current) return;
      if (nextSummary.status === "fulfilled") setSummary(nextSummary.value);
      if (nextFoods.status === "fulfilled") setFoods(nextFoods.value);
      if (nextFavorites.status === "fulfilled") setFavorites(nextFavorites.value);
      setErrors({
        meals: nextSummary.status === "rejected" ? "Não foi possível carregar sua alimentação." : undefined,
        foods: nextFoods.status === "rejected" ? loadError : undefined,
        favorites: nextFavorites.status === "rejected" ? loadError : undefined,
      });
      setLoading(false);
      setRefreshing(false);
    },
    [api, date],
  );
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => { ++requestVersion.current; };
    }, [load]),
  );
  const refresh = () => { setRefreshing(true); void refreshLocal().then(load, load); };
  const fetched = summary?.date === date ? summary : null;
  const daySummary = cachedSummary(date) ?? fetched;
  const confirmDelete = (title: string, message: string, confirmLabel: string, done: string, action: () => Promise<void>) => setDeleting({ title, message, confirmLabel, done, action });
  const showMeals = (savedDate: string) => { setSection("meals"); if (savedDate === date) void load(); else setDate(savedDate); };
  const repeatToday = async (favorite: FavoriteMeal) => {
    if (repeating) return;
    setRepeating(favorite.id);
    try {
      const today = localDate();
      await api.reuseFavoriteMeal(favorite.id, today, mealClock(), 1, favorite.category ?? null);
      tapFeedback();
      showToast(`${favorite.name} registrada agora.`);
      showMeals(today);
    } catch (cause) {
      showToast(cause instanceof Error && !(cause instanceof TypeError) && cause.message ? cause.message : "Não foi possível registrar a refeição neste aparelho.", "error");
    } finally { setRepeating(""); }
  };
  const sectionError = errors[section];
  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <FixedScreenHeader backLabel="Nutrição" /><ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        contentContainerStyle={s.content}
      >
        <MealSyncStatus/>
        <View style={s.titleRow}>
          <Text accessibilityRole="header" style={s.heading}>Alimentação</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Atualizar alimentação" disabled={refreshing} onPress={refresh} style={s.iconButton}><MaterialCommunityIcons name="refresh" size={22} color={c.link}/></Pressable>
        </View>
        <Segmented role="tab" options={sections} value={section} onChange={(value: Section) => setSection(value)} />
        {section === "meals" ? <>
          <DayStrip date={date} onChange={setDate} />
          <DailyNutritionCard summary={daySummary} loading={loading} error={daySummary ? "" : errors.meals ?? ""} onRefresh={() => void load()} onRegister={() => setMealForm(null)}/>
        </> : null}
        {sectionError && section !== "meals" ? (
          <View accessibilityRole="alert" style={s.errorBox}>
            <Text style={s.error}>{sectionError}</Text>
            <Pressable accessibilityRole="button" onPress={() => void load()} style={s.retry}>
              <Text style={s.link}>Tentar novamente</Text>
            </Pressable>
          </View>
        ) : null}
        {section === "meals" ? (
          daySummary ? (
            <Meals
              meals={daySummary.meals}
              queued={entries}
              onNew={() => setMealForm(null)}
              onEdit={setMealForm}
              onFavorite={async (meal) => {
                try {
                  await api.favoriteMeal(meal.id);
                  await load();
                  showToast("Refeição adicionada às favoritas.");
                } catch {
                  showToast("Não foi possível adicionar às favoritas. Confira a conexão e tente novamente.", "error");
                }
              }}
              onDelete={(meal) =>
                confirmDelete("Excluir refeição?", `${meal.name} será removida deste dia.`, "Excluir refeição", "Refeição excluída.", () =>
                  api.deleteMeal(meal.id),
                )
              }
            />
          ) : loading ? <ListSkeleton label="Carregando refeições" /> : null
        ) : section === "foods" ? (
          foods ? (
            <Foods
              foods={foods}
              onNew={() => setFoodForm(null)}
              onEdit={setFoodForm}
              onDelete={(food) =>
                confirmDelete(
                  "Excluir alimento?",
                  "Refeições anteriores serão preservadas.",
                  "Excluir alimento",
                  "Alimento excluído.",
                  () => api.deleteFood(food.id),
                )
              }
            />
          ) : loading ? <ListSkeleton label="Carregando alimentos" /> : null
        ) : favorites ? (
          <Favorites
            favorites={favorites}
            repeating={repeating}
            onOpen={setFavoriteForm}
            onRepeat={(favorite) => void repeatToday(favorite)}
            onDelete={(favorite) =>
              confirmDelete(
                "Excluir favorita?",
                "Refeições anteriores não serão alteradas.",
                "Excluir favorita",
                "Favorita excluída.",
                () => api.deleteFavoriteMeal(favorite.id),
              )
            }
          />
        ) : loading ? <ListSkeleton label="Carregando favoritas" /> : null}
      </ScrollView>
      {foodForm !== undefined ? (
        <FoodForm
          initial={foodForm}
          onClose={() => setFoodForm(undefined)}
          onSave={async (input) => {
            if (foodForm) await api.updateFood(foodForm.id, input);
            else await api.createFood(input);
            setFoodForm(undefined);
            showToast(foodForm ? "Alimento atualizado." : "Alimento cadastrado.");
            await load();
          }}
        />
      ) : null}
      {mealForm !== undefined ? (
        <MealForm
          onDietSave={async (input) => {
            await api.recordDietMeal(input);
            setMealForm(undefined);
            tapFeedback();
            showToast("Refeição registrada.");
            showMeals(input.date);
          }}
          date={date}
          foods={foods ?? []}
          foodState={{ loading: loading && !foods, error: foods ? "" : errors.foods ?? "", retry: () => void load() }}
          initial={mealForm}
          onClose={() => setMealForm(undefined)}
          onSave={async (input) => {
            if (mealForm) await api.updateMeal(mealForm.id, input);
            else await api.createMeal(input);
            setMealForm(undefined);
            tapFeedback();
            showToast(mealForm ? 'Refeição atualizada.' : 'Refeição registrada.');
            showMeals(input.date);
          }}
        />
      ) : null}
      {favoriteForm ? (
        <FavoriteForm
          favorite={favoriteForm}
          date={date}
          onClose={() => setFavoriteForm(null)}
          onRename={async (name) => {
            await api.renameFavoriteMeal(favoriteForm.id, name);
            setFavoriteForm(null);
            showToast("Nome da favorita salvo.");
            await load();
          }}
          onReuse={async (nextDate, time, multiplier, category) => {
            await api.reuseFavoriteMeal(
              favoriteForm.id,
              nextDate,
              time,
              multiplier,
              category,
            );
            setFavoriteForm(null);
            tapFeedback();
            showToast('Refeição registrada.');
            showMeals(nextDate);
          }}
        />
      ) : null}
      {deleting ? <ConfirmDialog title={deleting.title} message={deleting.message} onCancel={() => setDeleting(null)} confirmLabel={deleting.confirmLabel} onConfirm={async () => { await deleting.action(); setDeleting(null); showToast(deleting.done); await load(); }}/> : null}
    </SafeAreaView>
  );
}

function ListSkeleton({ label }: { label: string }) {
  return <SkeletonGroup label={label} style={{ gap: 10 }}><SkeletonCard lines={1} /><SkeletonCard lines={1} /></SkeletonGroup>;
}

function Meals({
  meals,
  queued,
  onNew,
  onEdit,
  onFavorite,
  onDelete,
}: {
  meals: Meal[];
  queued: QueuedMeal[];
  onNew(): void;
  onEdit(item: Meal): void;
  onFavorite(item: Meal): Promise<void>;
  onDelete(item: Meal): void;
}) {
  const { colors: c } = useAppTheme();
  const s = styles(c);
  return (
    <View style={s.stack}>
      <Text style={s.sectionTitle}>Refeições do dia</Text>
      {meals.length ? (
        [...meals].sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id)).map((meal) => {
          const pending = queued.find(e => e.request.id === meal.id);
          const category = mealCategoryLabel(meal.category);
          const locked = pending?.attempted === true;
          return (
            <View key={meal.id} style={s.card}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${meal.name}`} accessibilityHint={`${meal.time}, ${kcal(meal.calories)}, ${macrosSpoken(meal)}`} disabled={locked} aria-disabled={locked} onPress={() => onEdit(meal)} style={s.cardBody}>
                <View style={s.cardTop}>
                  <Text style={s.time}>{meal.time}</Text>
                  <Text numberOfLines={2} style={[s.cardTitle, s.grow]}>{meal.name}</Text>
                  <Text style={s.kcal}>{kcal(meal.calories)}</Text>
                </View>
                <Text style={s.muted}>{[category && category !== meal.name.trim() ? category : null, macros(meal)].filter(Boolean).join(" · ")}</Text>
                {meal.items.length ? <Text numberOfLines={2} style={s.muted}>{meal.items.map(item => `${item.foodName} ${item.quantity.toLocaleString('pt-BR')} ${unitLabel(item.servingUnit)}`).join(" · ")}</Text> : null}
                {pending ? <View style={s.badge}><MaterialCommunityIcons name={pending.error ? "alert-circle-outline" : "cloud-upload-outline"} size={14} color={pending.error ? c.warning : c.textMuted} /><Text style={[s.badgeText, pending.error && { color: c.warning }]}>{pending.error ? 'Pendente · precisa de revisão' : 'Salvo neste aparelho · envio pendente'}</Text></View> : null}
              </Pressable>
              <View style={s.cardActions}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Favoritar ${meal.name}`} disabled={!!pending} aria-disabled={!!pending} onPress={() => void onFavorite(meal)} style={[s.iconButton, !!pending && s.dim]}>
                  <MaterialCommunityIcons name="star-outline" size={22} color={c.link} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Excluir ${meal.name}`} onPress={() => onDelete(meal)} style={s.iconButton}>
                  <MaterialCommunityIcons name="delete-outline" size={22} color={c.danger} />
                </Pressable>
              </View>
            </View>
          );
        })
      ) : (
        <Empty
          title="Nenhuma refeição"
          scene="thumbFood"
          text="Registre por alimentos ou informe os totais nutricionais."
          action="Registrar refeição"
          onPress={onNew}
        />
      )}
    </View>
  );
}
function Foods({
  foods,
  onNew,
  onEdit,
  onDelete,
}: {
  foods: Food[];
  onNew(): void;
  onEdit(item: Food): void;
  onDelete(item: Food): void;
}) {
  const shownFoods = useShowMore(foods, 30);
  const { colors: c } = useAppTheme();
  const s = styles(c);
  return (
    <View style={s.stack}>
      <View style={s.sectionHeader}>
        <View style={s.grow}>
          <Text style={s.sectionTitle}>Meus alimentos</Text>
          <Text style={s.muted}>Porções para reutilizar nas refeições</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cadastrar alimento" onPress={onNew} style={s.primarySmall}>
          <Text style={s.primaryText}>Cadastrar</Text>
        </Pressable>
      </View>
      {foods.length ? (
        <>{shownFoods.visible.map((food) => (
          <View key={food.id} style={s.card}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${food.name}`} onPress={() => onEdit(food)} style={s.cardBody}>
              <View style={s.cardTop}>
                <Text numberOfLines={2} style={[s.cardTitle, s.grow]}>{food.name}{food.brand ? ` · ${food.brand}` : ""}</Text>
                <Text style={s.kcal}>{kcal(food.calories)}</Text>
              </View>
              <Text style={s.muted}>{formatNumber(food.servingAmount)} {unitLabel(food.servingUnit)} · {macros(food)}</Text>
            </Pressable>
            <View style={s.cardActions}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Excluir ${food.name}`} onPress={() => onDelete(food)} style={s.iconButton}>
                <MaterialCommunityIcons name="delete-outline" size={22} color={c.danger} />
              </Pressable>
            </View>
          </View>
        ))}<ShowMore shown={shownFoods.visible.length} total={shownFoods.total} onPress={shownFoods.more} noun="alimentos"/></>
      ) : (
        <Empty
          title="Nenhum alimento"
          text="Crie sua lista para registrar refeições rapidamente."
          action="Cadastrar alimento"
          onPress={onNew}
        />
      )}
    </View>
  );
}
function Favorites({
  favorites,
  repeating,
  onOpen,
  onRepeat,
  onDelete,
}: {
  favorites: FavoriteMeal[];
  repeating: string;
  onOpen(item: FavoriteMeal): void;
  onRepeat(item: FavoriteMeal): void;
  onDelete(item: FavoriteMeal): void;
}) {
  const { colors: c } = useAppTheme();
  const s = styles(c);
  return (
    <View style={s.stack}>
      <View>
        <Text style={s.sectionTitle}>Refeições favoritas</Text>
        <Text style={s.muted}>Repita agora em um toque ou abra para ajustar data, horário e porções</Text>
      </View>
      {favorites.length ? (
        favorites.map((item) => (
          <View key={item.id} style={[s.card, s.cardStacked]}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Usar ou renomear ${item.name}`} onPress={() => onOpen(item)} style={[s.cardBody, s.cardBodyStacked]}>
              <View style={s.cardTop}>
                <Text numberOfLines={2} style={[s.cardTitle, s.grow]}>{item.name}</Text>
                <Text style={s.kcal}>{kcal(item.calories)}</Text>
              </View>
              <Text style={s.muted}>{[mealCategoryLabel(item.category), macros(item)].filter(Boolean).join(" · ")}</Text>
            </Pressable>
            <View style={[s.cardActions, s.cardActionsStacked]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Repetir ${item.name} agora`} aria-busy={repeating === item.id} disabled={Boolean(repeating)} onPress={() => onRepeat(item)} style={[s.repeat, Boolean(repeating) && s.dim]}>
                <MaterialCommunityIcons name="repeat" size={18} color={c.link} />
                <Text style={s.link}>Repetir agora</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Excluir ${item.name}`} onPress={() => onDelete(item)} style={s.iconButton}>
                <MaterialCommunityIcons name="delete-outline" size={22} color={c.danger} />
              </Pressable>
            </View>
          </View>
        ))
      ) : (
        <Empty
          title="Nenhuma favorita"
          text="Toque na estrela de uma refeição para guardá-la aqui."
        />
      )}
    </View>
  );
}
function Empty({
  title,
  text,
  action,
  onPress,
  scene,
}: {
  title: string;
  text: string;
  action?: string;
  onPress?(): void;
  scene?: SceneName;
}) {
  const s = styles(useAppTheme().colors);
  return (
    <View style={s.empty}>
      {scene ? <SceneThumb scene={scene} size={88} /> : null}
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.muted}>{text}</Text>
      {action && onPress ? (
        <Pressable accessibilityRole="button" onPress={onPress} style={s.outline}>
          <Text style={s.link}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = (c: AppPalette) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.background },
    content: { padding: 20, paddingBottom: 50, gap: 16, maxWidth: 720, width: "100%", alignSelf: "center" },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
    heading: { ...Type.display, flex: 1, fontWeight: "800", letterSpacing: -0.6, color: c.text },
    grow: { flex: 1, minWidth: 0 },
    muted: { ...Type.label, color: c.textMuted },
    errorBox: { backgroundColor: c.dangerSoft, padding: 13, borderRadius: Radius.lg, gap: 4 },
    error: { ...Type.label, color: c.danger },
    retry: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
    stack: { gap: 10 },
    sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
    sectionTitle: { ...Type.title, color: c.text, fontWeight: "800" },
    primarySmall: { minHeight: 44, justifyContent: "center", backgroundColor: c.primary, paddingHorizontal: 16, borderRadius: Radius.lg },
    primaryText: { ...Type.label, color: c.onPrimary, fontWeight: "800" },
    card: { flexDirection: "row", alignItems: "center", backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: Radius.xl, paddingLeft: 14, paddingRight: 6 },
    cardBody: { flex: 1, minWidth: 0, paddingVertical: 14, gap: 4 },
    cardTop: { flexDirection: "row", alignItems: "baseline", gap: 8 },
    time: { ...Type.label, color: c.link, fontWeight: "800", fontVariant: ["tabular-nums"] },
    cardTitle: { ...Type.body, color: c.text, fontWeight: "700" },
    kcal: { ...Type.label, color: c.text, fontWeight: "700" },
    cardActions: { flexDirection: "row", alignItems: "center" },
    // Favorites keep the name on its own line; the actions sit underneath.
    cardStacked: { flexDirection: "column", alignItems: "stretch", paddingRight: 14, paddingBottom: 8 },
    cardBodyStacked: { flex: 0, paddingBottom: 8 },
    cardActionsStacked: { justifyContent: "space-between" },
    iconButton: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
    repeat: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, borderRadius: Radius.pill, backgroundColor: c.primarySoft },
    dim: { opacity: 0.45 },
    badge: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 20 },
    badgeText: { ...Type.caption, color: c.textMuted },
    link: { ...Type.label, color: c.link, fontWeight: "700" },
    empty: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: Radius.xl, padding: 20, gap: 9 },
    emptyTitle: { ...Type.bodyLarge, color: c.text, fontWeight: "800" },
    outline: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderColor: c.primary, borderRadius: Radius.md, paddingHorizontal: 14, alignSelf: "flex-start" },
  });
