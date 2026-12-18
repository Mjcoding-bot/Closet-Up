import {
  CabinetCompartment,
  CabinetDesign,
  CompartmentType,
  getCompartmentMeta,
} from '@/types/cabinetStudio';

/**
 * Real physical internal dimensions of the wardrobe cabinet.
 * Every compartment occupies integer height units (1 unit = 10 cm)
 * inside a fixed 180 cm (18u) tall bay, allowing fine 10 cm / 20 cm adjustments.
 */
export const UNIT_HEIGHT_CM = 10;
export const CABINET_MAX_UNITS_PER_BAY = 18;
export const CABINET_INTERIOR_HEIGHT_CM =
  CABINET_MAX_UNITS_PER_BAY * UNIT_HEIGHT_CM; // 180 cm
export const CABINET_INTERIOR_WIDTH_CM = 120; // 120 cm total (60 cm per bay in 2-Bay)
export const MIN_BAY_SPLIT_RATIO = 0.34; // ~40 cm minimum usable bay width
export const MAX_BAY_SPLIT_RATIO = 0.66; // ~80 cm maximum bay width
export const DEFAULT_BAY_SPLIT_RATIO = 0.5;

export function clampBaySplitRatio(ratio?: number): number {
  if (typeof ratio !== 'number' || Number.isNaN(ratio)) {
    return DEFAULT_BAY_SPLIT_RATIO;
  }
  const clamped = Math.max(
    MIN_BAY_SPLIT_RATIO,
    Math.min(MAX_BAY_SPLIT_RATIO, ratio)
  );
  // Snap cleanly to ~2% increments for crisp physical alignment
  return Math.round(clamped * 50) / 50;
}

export function getBayWidthCm(design: CabinetDesign, bay: 0 | 1): number {
  if (design.columns === 1) return CABINET_INTERIOR_WIDTH_CM;
  const split = clampBaySplitRatio(design.baySplitRatio);
  const leftCm = Math.round((CABINET_INTERIOR_WIDTH_CM * split) / 5) * 5;
  return bay === 0 ? leftCm : CABINET_INTERIOR_WIDTH_CM - leftCm;
}

export interface BayCapacityInfo {
  bay: 0 | 1;
  usedUnits: number;
  remainingUnits: number;
  usedCm: number;
  remainingCm: number;
  maxCm: number;
  isFull: boolean;
}

export interface LayoutValidationResult {
  valid: boolean;
  reason?: string;
}

export function unitsToCm(units: number): number {
  return units * UNIT_HEIGHT_CM;
}

export function getBayCapacity(
  design: CabinetDesign,
  bay: 0 | 1
): BayCapacityInfo {
  const usedUnits = design.compartments
    .filter((c) => c.bay === bay)
    .reduce((sum, c) => sum + c.heightUnits, 0);
  const remainingUnits = Math.max(0, CABINET_MAX_UNITS_PER_BAY - usedUnits);
  return {
    bay,
    usedUnits,
    remainingUnits,
    usedCm: unitsToCm(usedUnits),
    remainingCm: unitsToCm(remainingUnits),
    maxCm: CABINET_INTERIOR_HEIGHT_CM,
    isFull: remainingUnits === 0,
  };
}

export function getBayLabel(columns: 1 | 2, bay: 0 | 1): string {
  if (columns === 1) return 'your cabinet';
  return bay === 0 ? 'the Left Bay' : 'the Right Bay';
}

/**
 * Checks whether a new compartment of `type` can fit into `targetBay`.
 * If the default height is larger than remaining space but `minHeight` fits,
 * returns `fitHeightUnits = minHeight` so the user can still place it cleanly
 * without violating minimum physical dimensions.
 */
export function canAddCompartmentToBay(
  design: CabinetDesign,
  type: CompartmentType,
  targetBay: 0 | 1
): {
  canAdd: boolean;
  fitHeightUnits: number;
  reason?: string;
} {
  const meta = getCompartmentMeta(type);
  const cap = getBayCapacity(design, targetBay);
  const bayName = getBayLabel(design.columns, targetBay);

  if (cap.remainingUnits < meta.minHeight) {
    if (cap.remainingUnits === 0) {
      return {
        canAdd: false,
        fitHeightUnits: 0,
        reason: `Not enough space in ${bayName} (${cap.usedCm}/${cap.maxCm} cm used). Remove or resize a section to make room.`,
      };
    }
    return {
      canAdd: false,
      fitHeightUnits: 0,
      reason: `Not enough space for ${meta.label} (needs ${unitsToCm(meta.minHeight)} cm, only ${cap.remainingCm} cm left in ${bayName}). Resize or remove a section.`,
    };
  }

  const fitHeightUnits = Math.min(meta.defaultHeight, cap.remainingUnits);
  return { canAdd: true, fitHeightUnits };
}

/**
 * Checks whether resizing a specific compartment by `delta` units stays within
 * both the compartment's min/max limits AND the bay's fixed 180 cm boundary.
 */
export function canResizeCompartment(
  design: CabinetDesign,
  compartmentId: string,
  delta: number
): LayoutValidationResult & { nextUnits: number } {
  const comp = design.compartments.find((c) => c.id === compartmentId);
  if (!comp) {
    return { valid: false, nextUnits: 0, reason: 'Compartment not found.' };
  }
  const meta = getCompartmentMeta(comp.type);
  const nextUnits = comp.heightUnits + delta;

  if (nextUnits < meta.minHeight) {
    return {
      valid: false,
      nextUnits: comp.heightUnits,
      reason: `${meta.label} cannot be smaller than ${unitsToCm(meta.minHeight)} cm.`,
    };
  }
  if (nextUnits > meta.maxHeight) {
    return {
      valid: false,
      nextUnits: comp.heightUnits,
      reason: `${meta.label} cannot exceed ${unitsToCm(meta.maxHeight)} cm.`,
    };
  }

  if (delta > 0) {
    const cap = getBayCapacity(design, comp.bay);
    if (cap.remainingUnits < delta) {
      const bayName = getBayLabel(design.columns, comp.bay);
      return {
        valid: false,
        nextUnits: comp.heightUnits,
        reason: `Not enough space in ${bayName} to make ${meta.label} taller. Resize or remove another section first.`,
      };
    }
  }

  return { valid: true, nextUnits };
}

/**
 * Edge-based vertical resize that automatically adjusts neighboring
 * compartments when the bay is full (transferring space only if the neighbor
 * stays above its minimum usable physical height).
 */
export function resizeCompartmentByEdge(
  design: CabinetDesign,
  compartmentId: string,
  edge: 'top' | 'bottom',
  deltaUnits: number
): {
  changed: boolean;
  design: CabinetDesign;
  reason?: string;
} {
  if (deltaUnits === 0) {
    return { changed: false, design };
  }

  const target = design.compartments.find((c) => c.id === compartmentId);
  if (!target) {
    return { changed: false, design, reason: 'Compartment not found.' };
  }

  const meta = getCompartmentMeta(target.type);
  const step = deltaUnits > 0 ? 1 : -1;
  const nextUnits = target.heightUnits + step;

  if (nextUnits < meta.minHeight) {
    return {
      changed: false,
      design,
      reason: `${meta.label} cannot be smaller than ${unitsToCm(meta.minHeight)} cm.`,
    };
  }
  if (nextUnits > meta.maxHeight) {
    return {
      changed: false,
      design,
      reason: `${meta.label} cannot exceed ${unitsToCm(meta.maxHeight)} cm.`,
    };
  }

  const bayItems = design.compartments.filter((c) => c.bay === target.bay);
  const idxInBay = bayItems.findIndex((c) => c.id === compartmentId);

  // Dragging the TOP edge moves the divider between this compartment and the one above it
  if (edge === 'top') {
    const above = idxInBay > 0 ? bayItems[idxInBay - 1] : null;
    if (above) {
      const aboveMeta = getCompartmentMeta(above.type);
      const nextAboveUnits = above.heightUnits - step;
      if (
        nextAboveUnits >= aboveMeta.minHeight &&
        nextAboveUnits <= aboveMeta.maxHeight
      ) {
        return {
          changed: true,
          design: {
            ...design,
            templateId: undefined,
            compartments: design.compartments.map((c) => {
              if (c.id === compartmentId) {
                return { ...c, heightUnits: nextUnits };
              }
              if (c.id === above.id) {
                return { ...c, heightUnits: nextAboveUnits };
              }
              return c;
            }),
          },
        };
      }
      if (nextAboveUnits < aboveMeta.minHeight) {
        return {
          changed: false,
          design,
          reason: `${aboveMeta.label} is already at its minimum height (${unitsToCm(aboveMeta.minHeight)} cm).`,
        };
      }
      return {
        changed: false,
        design,
        reason: `${aboveMeta.label} cannot exceed ${unitsToCm(aboveMeta.maxHeight)} cm.`,
      };
    }
  }

  // Shrinking from the bottom edge always succeeds within minHeight
  if (step < 0) {
    return {
      changed: true,
      design: {
        ...design,
        templateId: undefined,
        compartments: design.compartments.map((c) =>
          c.id === compartmentId ? { ...c, heightUnits: nextUnits } : c
        ),
      },
    };
  }

  // Growing from the bottom edge: first use any free remaining space in this bay
  const cap = getBayCapacity(design, target.bay);
  if (cap.remainingUnits >= 1) {
    return {
      changed: true,
      design: {
        ...design,
        templateId: undefined,
        compartments: design.compartments.map((c) =>
          c.id === compartmentId ? { ...c, heightUnits: nextUnits } : c
        ),
      },
    };
  }

  // Bay is full: try borrowing 1u from the adjacent neighbor below
  const neighborIdx = idxInBay + 1;
  const neighbor =
    neighborIdx >= 0 && neighborIdx < bayItems.length
      ? bayItems[neighborIdx]
      : null;

  if (neighbor) {
    const neighborMeta = getCompartmentMeta(neighbor.type);
    if (neighbor.heightUnits - 1 >= neighborMeta.minHeight) {
      return {
        changed: true,
        design: {
          ...design,
          templateId: undefined,
          compartments: design.compartments.map((c) => {
            if (c.id === compartmentId) {
              return { ...c, heightUnits: nextUnits };
            }
            if (c.id === neighbor.id) {
              return { ...c, heightUnits: neighbor.heightUnits - 1 };
            }
            return c;
          }),
        },
      };
    }
    return {
      changed: false,
      design,
      reason: `${neighborMeta.label} is already at its minimum height (${unitsToCm(neighborMeta.minHeight)} cm).`,
    };
  }

  return {
    changed: false,
    design,
    reason: `Not enough space in ${getBayLabel(design.columns, target.bay)}. Remove or shrink another section first.`,
  };
}

/**
 * Checks whether moving a compartment to the opposite bay fits within that bay's
 * remaining physical capacity.
 */
export function canMoveCompartmentToBay(
  design: CabinetDesign,
  compartmentId: string,
  targetBay: 0 | 1
): LayoutValidationResult {
  if (design.columns !== 2) {
    return { valid: false, reason: 'Switch to 2-Bay layout to move sections across bays.' };
  }
  const comp = design.compartments.find((c) => c.id === compartmentId);
  if (!comp) {
    return { valid: false, reason: 'Compartment not found.' };
  }
  if (comp.bay === targetBay) {
    return { valid: true };
  }

  const targetCap = getBayCapacity(design, targetBay);
  const targetBayName = getBayLabel(design.columns, targetBay);
  if (targetCap.remainingUnits < comp.heightUnits) {
    return {
      valid: false,
      reason: `Not enough space in ${targetBayName} (${targetCap.remainingCm} cm left, needs ${unitsToCm(comp.heightUnits)} cm).`,
    };
  }

  return { valid: true };
}

/**
 * Ensures any loaded or migrated CabinetDesign strictly obeys the fixed
 * 180 cm (18u × 10 cm) per-bay capacity and each compartment's min/max physical limits.
 * Automatically migrates legacy 30 cm-unit designs (scale × 3) without altering proportions.
 */
export function sanitizeCabinetDesign(design: CabinetDesign): CabinetDesign {
  const scaleFactor = design.unitScaleCm === 10 ? 1 : 3;
  const usedByBay: Record<0 | 1, number> = { 0: 0, 1: 0 };
  const validComps: CabinetCompartment[] = [];

  for (const rawComp of design.compartments) {
    const bay: 0 | 1 = design.columns === 1 ? 0 : rawComp.bay === 1 ? 1 : 0;
    const meta = getCompartmentMeta(rawComp.type);
    const scaledUnits = Math.round(rawComp.heightUnits * scaleFactor);
    const clampedUnits = Math.max(
      meta.minHeight,
      Math.min(meta.maxHeight, scaledUnits)
    );
    const remaining = CABINET_MAX_UNITS_PER_BAY - usedByBay[bay];
    if (remaining < meta.minHeight) {
      // Does not physically fit in this bay — drop excess overflow safely
      continue;
    }
    const finalUnits = Math.min(clampedUnits, remaining);
    usedByBay[bay] += finalUnits;
    validComps.push({
      ...rawComp,
      bay,
      heightUnits: finalUnits,
    });
  }

  return {
    ...design,
    unitScaleCm: 10,
    baySplitRatio: clampBaySplitRatio(design.baySplitRatio),
    compartments: validComps,
  };
}
