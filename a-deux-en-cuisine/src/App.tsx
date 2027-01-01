import React, { useEffect, useState } from 'react';
import { TabType, Recipe } from './types';
import { useData } from './hooks/useData';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SupabaseSettingsModal } from './components/SupabaseSettingsModal';
import { ShoppingTab } from './components/shopping/ShoppingTab';
import { CalendarTab } from './components/calendar/CalendarTab';
import { RecipesTab } from './components/recipes/RecipesTab';
import { ManageCategoriesModal } from './components/shopping/ManageCategoriesModal';
import { AislesProvider } from './lib/aisles';
import { RecipeOptionsProvider } from './lib/recipeOptions';
import { useTags } from './hooks/useTags';
import { SplashScreen } from './components/SplashScreen';
import { buildKnownIngredients } from './components/recipes/IngredientNameInput';
import { ImportListModal } from './components/shopping/ImportListModal';
import { readImportFromHash } from './lib/importList';
import { useWine } from './hooks/useWine';
import { WineTab } from './components/wine/WineTab';
import { WineStoreContext } from './components/wine/WinePairingHint';

// test de déploiement antoine

export default function App() {
  const [currentTab, setCurrentTab] = useState<TabType>('courses');
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);
  // Recette à planifier : transmise au calendrier, qui ouvre le formulaire avec la recette présélectionnée  
  const [planRequest, setPlanRequest] = useState<Recipe | null>(null);
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  // Liste partagée depuis une autre app (raccourci iPhone → …/#import=<texte>)
  const [importText, setImportText] = useState<string | null>(() => readImportFromHash(window.location.hash));

  useEffect(() => {
    const onHashChange = () => {
      const text = readImportFromHash(window.location.hash);
      if (text) setImportText(text);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const closeImport = () => {
    setImportText(null);
    // On retire le texte de l'adresse pour ne pas le réimporter en rechargeant la page
    history.replaceState(null, '', window.location.pathname + window.location.search);
  };

  const {
    aisleNames,
    aisleCategories,
    aislesTableMissing,
    addAisle,
    renameAisle,
    deleteAisle,
    moveAisle,
    recipes,
    meals,
    shoppingItems,
    isOnline,
    isSyncing,
    isSupabaseLive,
    syncError,
    pendingCount,
    lastSyncTime,
    reloadFromSupabase,
    persist,
    setRecipes,
    addShoppingItem,
    addMultipleShoppingItems,
    toggleShoppingItem,
    updateShoppingItem,
    deleteShoppingItem,
    clearCheckedShoppingItems,
    clearAllShoppingItems,
    addMeal,
    updateMeal,
    deleteMeal,
    duplicateMeal,
    addRecipe,
    updateRecipe,
    deleteRecipe,
  } = useData();

  // Tags des recettes (liste commune gérée depuis l'éditeur de recette)
  const { tagNames, tagsTableMissing, addTag, deleteTag, tagUsage } = useTags({ recipes, setRecipes, persist, isOnline });

  // Frigo à vin (tables Supabase wines, wine_bottles…)
  const wineStore = useWine({ persist, isOnline });

  // Unchecked items count for bottom nav badge
  const uncheckedShoppingCount = shoppingItems.filter((i) => !i.checked).length;

  const handlePlanRecipeFromTab = (recipe: Recipe) => {
    setPlanRequest(recipe);
    setCurrentTab('calendrier');
  };

  return (
    <AislesProvider aisles={aisleNames}>
    <RecipeOptionsProvider
      value={{ tagNames, tagsTableMissing, addTag, deleteTag, tagUsage, openCategories: () => setIsCategoriesOpen(true), knownIngredients: buildKnownIngredients(recipes, shoppingItems) }}
    >
    <div className="min-h-screen bg-[#FBF6EE] text-[#3E2C23] flex flex-col selection:bg-[#C65D3B]/20 selection:text-[#C65D3B]">
      {/* Écran d'accueil « Bon appétit ! » (2 secondes à chaque ouverture) */}
      <SplashScreen />

      {/* Top Header */}
      <Header
        isOnline={isOnline}
        isSupabaseLive={isSupabaseLive}
        isSyncing={isSyncing}
        onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
      />

      {/* Main Content Area */}
      <WineStoreContext.Provider value={wineStore}>
      <main className="flex-1 w-full max-w-3xl mx-auto">
        {currentTab === 'courses' && (
          <ShoppingTab
            items={shoppingItems}
            recipes={recipes}
            onToggleItem={toggleShoppingItem}
            onAddItem={addShoppingItem}
            onUpdateItem={updateShoppingItem}
            onDeleteItem={deleteShoppingItem}
            onClearChecked={clearCheckedShoppingItems}
            onClearAll={clearAllShoppingItems}
            onSwitchToCalendar={() => setCurrentTab('calendrier')}
            onOpenCategories={() => setIsCategoriesOpen(true)}
          />
        )}

        {currentTab === 'calendrier' && (
          <CalendarTab
            meals={meals}
            recipes={recipes}
            onAddMeal={addMeal}
            onUpdateMeal={updateMeal}
            onDeleteMeal={deleteMeal}
            onAddIngredientsToShopping={addMultipleShoppingItems}
            onUpdateRecipe={updateRecipe}
            onDeleteRecipe={deleteRecipe}
            shoppingItems={shoppingItems}
            planRequest={planRequest}
            onPlanRequestHandled={() => setPlanRequest(null)}
          />
        )}

        {currentTab === 'recettes' && (
          <RecipesTab
            recipes={recipes}
            meals={meals}
            onAddRecipe={addRecipe}
            onUpdateRecipe={updateRecipe}
            onDeleteRecipe={deleteRecipe}
            onPlanRecipe={handlePlanRecipeFromTab}
            onAddIngredientsToShopping={addMultipleShoppingItems}
            shoppingItems={shoppingItems}
          />
        )}

        {currentTab === 'vins' && <WineTab store={wineStore} recipes={recipes} meals={meals} />}
      </main>
      </WineStoreContext.Provider>

      {/* Discrete Offline Indicator */}
      <OfflineIndicator
        isOnline={isOnline}
        pendingCount={pendingCount}
        syncError={syncError}
        onRetry={reloadFromSupabase}
      />

      {/* Supabase Realtime & Config Drawer Modal */}
      <SupabaseSettingsModal
        isOpen={isSupabaseModalOpen}
        onClose={() => setIsSupabaseModalOpen(false)}
        isOnline={isOnline}
        isSupabaseLive={isSupabaseLive}
        isSyncing={isSyncing}
        syncError={syncError}
        lastSyncTime={lastSyncTime}
        onRefresh={reloadFromSupabase}
      />

      {/* Gestion des catégories d'aliments */}
      <ManageCategoriesModal
        isOpen={isCategoriesOpen}
        onClose={() => setIsCategoriesOpen(false)}
        aisleNames={aisleNames}
        aisleCategories={aisleCategories}
        tableMissing={aislesTableMissing}
        shoppingItems={shoppingItems}
        recipes={recipes}
        onAdd={addAisle}
        onRename={renameAisle}
        onDelete={deleteAisle}
        onMove={moveAisle}
      />

      {/* Import d'une liste partagée (Cookidoo…) */}
      {importText && (
        <ImportListModal
          key={importText}
          text={importText}
          shoppingItems={shoppingItems}
          recipes={recipes}
          onClose={closeImport}
          onConfirm={(items) => {
            addMultipleShoppingItems(items);
            setCurrentTab('courses');
          }}
          onSaveRecipe={(recipe, ingredients) => {
            addRecipe(recipe, ingredients);
            setCurrentTab('recettes');
          }}
        />
      )}

      {/* Fixed Bottom Navigation */}
      <BottomNav
        currentTab={currentTab}
        onChangeTab={setCurrentTab}
        shoppingItemsCount={uncheckedShoppingCount}
      />
    </div>
    </RecipeOptionsProvider>
    </AislesProvider>
  );
}
