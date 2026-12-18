import {
  CabinetCompartment,
  CabinetDesign,
  CompartmentType,
  getCompartmentMeta,
} from '@/types/cabinetStudio';
import {
  CabinetSection,
  ClothingCategory,
  ClothingItem,
} from '@/types/wardrobe';

export interface CabinetPlacementOption {
  compartmentId: string;
  label: string;
  cabinetSection: CabinetSection;
  type: CompartmentType;
}

export function cabinetSectionForCompartmentType(
  type: CompartmentType
): CabinetSection {
  switch (type) {
    case 'hanging':
      return 'hanging';
    case 'shelves':
      return 'shelves';
    case 'shoes':
      return 'shoes';
    case 'drawers':
    case 'bags':
    case 'accessories':
      return 'drawer';
  }
}

/**
 * Generates clean, human-readable placement chips matching the user's actual
 * customized Cabinet Studio layout (e.g., "Hanging Rail 1", "Bag Storage", "Shoe Rack").
 */
export function getCabinetPlacementOptions(
  design: CabinetDesign
): CabinetPlacementOption[] {
  const countsByType: Record<string, number> = {};
  for (const comp of design.compartments) {
    countsByType[comp.type] = (countsByType[comp.type] ?? 0) + 1;
  }

  const seenByType: Record<string, number> = {};
  const isTwoBay = design.columns === 2;

  return design.compartments.map((comp) => {
    const baseLabel = getCompartmentMeta(comp.type).label;
    const totalOfType = countsByType[comp.type] ?? 1;
    const indexOfType = (seenByType[comp.type] ?? 0) + 1;
    seenByType[comp.type] = indexOfType;

    let label = baseLabel;
    if (totalOfType > 1) {
      if (isTwoBay) {
        const side = comp.bay === 0 ? 'Left' : 'Right';
        label = `${side} ${baseLabel} ${indexOfType}`;
      } else {
        label = `${baseLabel} ${indexOfType}`;
      }
    }

    return {
      compartmentId: comp.id,
      label,
      cabinetSection: cabinetSectionForCompartmentType(comp.type),
      type: comp.type,
    };
  });
}

/**
 * Default clothing category to pre-select when tapping "+ Add" inside a compartment.
 */
export function defaultCategoryForCompartment(
  type: CompartmentType
): ClothingCategory {
  switch (type) {
    case 'hanging':
      return 'Tops';
    case 'shelves':
      return 'Bottoms';
    case 'drawers':
      return 'Accessories';
    case 'shoes':
      return 'Shoes';
    case 'bags':
      return 'Bags';
    case 'accessories':
      return 'Accessories';
  }
}

/**
 * Preferred compartment type order for a given clothing item so every garment
 * lands in the most natural compartment of any custom cabinet layout.
 */
function preferredCompartmentTypes(item: ClothingItem): CompartmentType[] {
  if (item.category === 'Shoes' || item.cabinetSection === 'shoes') {
    return ['shoes', 'shelves', 'drawers'];
  }
  if (item.category === 'Bags') {
    return ['bags', 'shelves', 'accessories', 'drawers'];
  }
  if (item.category === 'Accessories' || item.cabinetSection === 'drawer') {
    return ['accessories', 'drawers', 'bags', 'shelves'];
  }
  if (
    item.category === 'Bottoms' ||
    item.category === 'Knitwear' ||
    item.cabinetSection === 'shelves'
  ) {
    return ['shelves', 'hanging', 'drawers'];
  }
  // Tops, Outerwear, Dresses
  return ['hanging', 'shelves'];
}

/**
 * Distributes the user's existing clothing items across the compartments of
 * their saved CabinetDesign without losing items when layouts change.
 */
export function assignItemsToCompartments(
  design: CabinetDesign,
  items: ClothingItem[]
): Record<string, ClothingItem[]> {
  const result: Record<string, ClothingItem[]> = {};
  for (const comp of design.compartments) {
    result[comp.id] = [];
  }

  if (design.compartments.length === 0 || items.length === 0) {
    return result;
  }

  const byType: Record<CompartmentType, CabinetCompartment[]> = {
    hanging: [],
    shelves: [],
    drawers: [],
    shoes: [],
    bags: [],
    accessories: [],
  };
  for (const comp of design.compartments) {
    byType[comp.type].push(comp);
  }

  const validCompIds = new Set(design.compartments.map((c) => c.id));
  const unassigned: ClothingItem[] = [];

  // 1. Honor explicit user-assigned compartmentId whenever that compartment still exists
  for (const item of items) {
    if (item.compartmentId && validCompIds.has(item.compartmentId)) {
      result[item.compartmentId].push(item);
    } else {
      unassigned.push(item);
    }
  }

  // 2. Auto-distribute remaining unassigned items across matching compartments
  const buckets = new Map<CompartmentType, ClothingItem[]>();
  const overflow: ClothingItem[] = [];

  for (const item of unassigned) {
    const prefs = preferredCompartmentTypes(item);
    const matchedType = prefs.find((t) => byType[t].length > 0);
    if (matchedType) {
      const list = buckets.get(matchedType) ?? [];
      list.push(item);
      buckets.set(matchedType, list);
    } else {
      overflow.push(item);
    }
  }

  // Distribute each bucket across available compartments of that type
  for (const [type, bucketItems] of buckets.entries()) {
    const targets = byType[type];
    if (targets.length === 1) {
      result[targets[0].id].push(...bucketItems);
      continue;
    }

    // Multiple compartments of the same type (e.g., Double Hanging Wardrobe):
    // Keep Bottoms/Outerwear naturally separated when possible, otherwise balance cleanly.
    if (type === 'hanging') {
      const bottoms = bucketItems.filter(
        (i) => i.category === 'Bottoms' || i.cabinetSection === 'shelves'
      );
      const outerwear = bucketItems.filter(
        (i) => i.category === 'Outerwear' || i.category === 'Dresses'
      );
      const tops = bucketItems.filter(
        (i) => !bottoms.includes(i) && !outerwear.includes(i)
      );

      if (targets.length === 2) {
        if (bottoms.length > 0) {
          result[targets[0].id].push(...tops, ...outerwear);
          result[targets[1].id].push(...bottoms);
        } else if (outerwear.length > 0 && tops.length > 0) {
          result[targets[0].id].push(...tops);
          result[targets[1].id].push(...outerwear);
        } else {
          // Even split across the 2 rails
          const mid = Math.ceil(bucketItems.length / 2);
          result[targets[0].id].push(...bucketItems.slice(0, mid));
          result[targets[1].id].push(...bucketItems.slice(mid));
        }
      } else {
        // 3+ hanging rails
        result[targets[0].id].push(...tops);
        if (bottoms.length > 0) {
          result[targets[1].id].push(...bottoms);
          result[targets[2].id].push(...outerwear);
        } else if (outerwear.length > 0) {
          result[targets[1].id].push(...outerwear);
        } else {
          const perRail = Math.ceil(bucketItems.length / targets.length);
          result[targets[0].id] = [];
          targets.forEach((t, idx) => {
            result[t.id].push(
              ...bucketItems.slice(idx * perRail, (idx + 1) * perRail)
            );
          });
        }
      }
      continue;
    }

    // For multiple shelves / drawers / shoes / bags / accessories: split evenly
    const perComp = Math.ceil(bucketItems.length / targets.length);
    targets.forEach((t, idx) => {
      result[t.id].push(...bucketItems.slice(idx * perComp, (idx + 1) * perComp));
    });
  }

  // Any unmatched items (e.g. cabinet only has a shoe rack) go into the first compartment
  if (overflow.length > 0) {
    result[design.compartments[0].id].push(...overflow);
  }

  return result;
}
