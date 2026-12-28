import { useQuery } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';

export const BUILT_IN_VEHICLE_CATEGORIES = [
  { category_key: 'car', icon_key: 'car-front' },
  { category_key: 'bike', icon_key: 'motorcycle' },
  { category_key: 'other', icon_key: 'package' },
] as const;

export const workspaceVehicleCategoriesQueryKey = (workspaceId?: string) =>
  ['workspace-vehicle-categories', workspaceId] as const;

export function normalizeVehicleCategoryKey(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export function useWorkspaceVehicleCategories(supabase: SupabaseClient, workspaceId?: string) {
  return useQuery({
    queryKey: workspaceVehicleCategoriesQueryKey(workspaceId),
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workspace_vehicle_categories')
        .select('category_key, icon_key')
        .eq('workspace_id', workspaceId!)
        .order('category_key');
      if (error) throw error;

      const values = new Map<string, string>();
      const icons: Record<string, string> = {};
      for (const category of BUILT_IN_VEHICLE_CATEGORIES) {
        values.set(category.category_key, category.category_key);
        icons[category.category_key] = category.icon_key;
      }
      for (const row of data ?? []) {
        const key = normalizeVehicleCategoryKey(row.category_key);
        if (!key) continue;
        values.set(key, key);
        if (row.icon_key) icons[key] = row.icon_key;
      }
      return { values: [...values.values()], icons };
    },
  });
}
