export type CabinetMaterialId =
  | 'natural-oak'
  | 'walnut'
  | 'white-wood'
  | 'dark-wood'
  | 'matte-black'
  | 'blush-rose'
  | 'dusty-mauve'
  | 'sage-mist'
  | 'champagne-gold'
  | 'soft-lavender';

export type CabinetInteriorId =
  | 'warm-beige'
  | 'cream'
  | 'light-taupe'
  | 'charcoal'
  | 'soft-blush'
  | 'dusty-rose'
  | 'sage-linen'
  | 'lavender-silk'
  | 'champagne-silk';

export type CabinetStyleId = 'open' | 'sliding' | 'hinged';

export type CompartmentType =
  | 'hanging'
  | 'shelves'
  | 'drawers'
  | 'shoes'
  | 'bags'
  | 'accessories';

export interface CabinetCompartment {
  id: string;
  type: CompartmentType;
  /** Column index: 0 = Left (or Full when columns === 1), 1 = Right */
  bay: 0 | 1;
  /** Relative height weight from 1 (compact) to 4 (tall) */
  heightUnits: number;
}

export interface CabinetDesign {
  columns: 1 | 2;
  /** Left-bay width ratio in 2-Bay mode (0.34..0.66, default 0.50 = 60/60 cm) */
  baySplitRatio?: number;
  /** Scale of heightUnits in cm (10 cm per unit; legacy saved designs default to 30 cm and auto-migrate) */
  unitScaleCm?: 10;
  material: CabinetMaterialId;
  interior: CabinetInteriorId;
  style: CabinetStyleId;
  compartments: CabinetCompartment[];
  templateId?: string;
}

export interface MaterialSpec {
  id: CabinetMaterialId;
  label: string;
  frameBase: string;
  frameDark: string;
  frameHighlight: string;
  grainColor: string;
  shelfFace: string;
  drawerFace: string;
  rodColor: string;
  handleColor: string;
  isDark: boolean;
}

export interface InteriorSpec {
  id: CabinetInteriorId;
  label: string;
  wallColor: string;
  recessShadow: string;
  dividerTint: string;
  labelColor: string;
  isDark: boolean;
}

export interface StyleSpec {
  id: CabinetStyleId;
  label: string;
  subtitle: string;
}

export interface CompartmentMeta {
  type: CompartmentType;
  label: string;
  shortLabel: string;
  description: string;
  defaultHeight: number;
  minHeight: number;
  maxHeight: number;
}

export interface CabinetTemplate {
  id: string;
  name: string;
  subtitle: string;
  design: Omit<CabinetDesign, 'templateId'>;
}

export const CABINET_MATERIALS: MaterialSpec[] = [
  {
    id: 'natural-oak',
    label: 'Natural Oak',
    frameBase: '#CBB089',
    frameDark: '#A6885E',
    frameHighlight: '#DFC9A6',
    grainColor: 'rgba(92, 64, 34, 0.16)',
    shelfFace: '#C3A57B',
    drawerFace: '#D2B995',
    rodColor: '#B8ACA0',
    handleColor: '#7E6548',
    isDark: false,
  },
  {
    id: 'walnut',
    label: 'Walnut',
    frameBase: '#5D402B',
    frameDark: '#3F291A',
    frameHighlight: '#79563D',
    grainColor: 'rgba(28, 16, 8, 0.24)',
    shelfFace: '#543925',
    drawerFace: '#684831',
    rodColor: '#C5B6A2',
    handleColor: '#C9B190',
    isDark: true,
  },
  {
    id: 'white-wood',
    label: 'White Wood',
    frameBase: '#EFECE6',
    frameDark: '#D6D0C5',
    frameHighlight: '#FAF8F4',
    grainColor: 'rgba(130, 122, 110, 0.12)',
    shelfFace: '#E7E3DB',
    drawerFace: '#F5F2EC',
    rodColor: '#B5AEA5',
    handleColor: '#8E867B',
    isDark: false,
  },
  {
    id: 'dark-wood',
    label: 'Dark Wood',
    frameBase: '#332720',
    frameDark: '#201813',
    frameHighlight: '#4A3A30',
    grainColor: 'rgba(12, 8, 5, 0.3)',
    shelfFace: '#2E231D',
    drawerFace: '#3C2F27',
    rodColor: '#AFA395',
    handleColor: '#BFA98E',
    isDark: true,
  },
  {
    id: 'matte-black',
    label: 'Matte Black',
    frameBase: '#212122',
    frameDark: '#131314',
    frameHighlight: '#363638',
    grainColor: 'rgba(255, 255, 255, 0.05)',
    shelfFace: '#1D1D1E',
    drawerFace: '#29292B',
    rodColor: '#9E9B96',
    handleColor: '#B5A896',
    isDark: true,
  },
  {
    id: 'blush-rose',
    label: 'Blush Rose',
    frameBase: '#E7C4C8',
    frameDark: '#CFA4AA',
    frameHighlight: '#F4DBDE',
    grainColor: 'rgba(138, 86, 94, 0.12)',
    shelfFace: '#DFB9BE',
    drawerFace: '#EED0D4',
    rodColor: '#C9B199',
    handleColor: '#A98267',
    isDark: false,
  },
  {
    id: 'dusty-mauve',
    label: 'Dusty Mauve',
    frameBase: '#B997A2',
    frameDark: '#967480',
    frameHighlight: '#CFAFB9',
    grainColor: 'rgba(72, 42, 54, 0.16)',
    shelfFace: '#AF8C97',
    drawerFace: '#C3A3AD',
    rodColor: '#D6C4B0',
    handleColor: '#E0C7A8',
    isDark: true,
  },
  {
    id: 'sage-mist',
    label: 'Sage Mist',
    frameBase: '#B5C4B1',
    frameDark: '#93A48E',
    frameHighlight: '#CCD8C8',
    grainColor: 'rgba(58, 76, 56, 0.14)',
    shelfFace: '#AABAA6',
    drawerFace: '#C0CEBC',
    rodColor: '#C2B7A6',
    handleColor: '#8B7960',
    isDark: false,
  },
  {
    id: 'champagne-gold',
    label: 'Champagne',
    frameBase: '#DEC7A4',
    frameDark: '#BFA37B',
    frameHighlight: '#EFE0C6',
    grainColor: 'rgba(126, 96, 52, 0.14)',
    shelfFace: '#D6BC96',
    drawerFace: '#E5D1B3',
    rodColor: '#C9B08A',
    handleColor: '#9A7D52',
    isDark: false,
  },
  {
    id: 'soft-lavender',
    label: 'Lavender',
    frameBase: '#CFC4DC',
    frameDark: '#AEA0C0',
    frameHighlight: '#E2DAEC',
    grainColor: 'rgba(84, 68, 108, 0.13)',
    shelfFace: '#C5B9D3',
    drawerFace: '#D8CFE3',
    rodColor: '#BEB8C8',
    handleColor: '#867899',
    isDark: false,
  },
];

export const CABINET_INTERIORS: InteriorSpec[] = [
  {
    id: 'warm-beige',
    label: 'Warm Beige',
    wallColor: '#EAE2D5',
    recessShadow: '#D7CCBB',
    dividerTint: 'rgba(92, 74, 56, 0.14)',
    labelColor: '#6B6257',
    isDark: false,
  },
  {
    id: 'cream',
    label: 'Cream',
    wallColor: '#F6F3EC',
    recessShadow: '#E6E0D3',
    dividerTint: 'rgba(92, 74, 56, 0.1)',
    labelColor: '#746C62',
    isDark: false,
  },
  {
    id: 'light-taupe',
    label: 'Light Taupe',
    wallColor: '#D9D0C5',
    recessShadow: '#C4B9AC',
    dividerTint: 'rgba(64, 54, 44, 0.16)',
    labelColor: '#564E45',
    isDark: false,
  },
  {
    id: 'charcoal',
    label: 'Charcoal',
    wallColor: '#2B2927',
    recessShadow: '#1D1B1A',
    dividerTint: 'rgba(255, 255, 255, 0.1)',
    labelColor: '#CFC8BE',
    isDark: true,
  },
  {
    id: 'soft-blush',
    label: 'Soft Blush',
    wallColor: '#F8ECEE',
    recessShadow: '#EAD6DA',
    dividerTint: 'rgba(138, 86, 94, 0.12)',
    labelColor: '#7D5A60',
    isDark: false,
  },
  {
    id: 'dusty-rose',
    label: 'Dusty Rose',
    wallColor: '#EAD7DB',
    recessShadow: '#D6BCC2',
    dividerTint: 'rgba(116, 70, 80, 0.15)',
    labelColor: '#6B4850',
    isDark: false,
  },
  {
    id: 'sage-linen',
    label: 'Sage Linen',
    wallColor: '#E6ECE4',
    recessShadow: '#CFD9CC',
    dividerTint: 'rgba(66, 84, 64, 0.14)',
    labelColor: '#526350',
    isDark: false,
  },
  {
    id: 'lavender-silk',
    label: 'Lavender',
    wallColor: '#EEEAF4',
    recessShadow: '#DBD3E7',
    dividerTint: 'rgba(84, 68, 108, 0.13)',
    labelColor: '#625674',
    isDark: false,
  },
  {
    id: 'champagne-silk',
    label: 'Champagne',
    wallColor: '#F4EBDD',
    recessShadow: '#E3D4BE',
    dividerTint: 'rgba(118, 92, 54, 0.13)',
    labelColor: '#736149',
    isDark: false,
  },
];

export const CABINET_STYLES: StyleSpec[] = [
  {
    id: 'open',
    label: 'Open Wardrobe',
    subtitle: 'Architectural open shelving',
  },
  {
    id: 'sliding',
    label: 'Sliding Doors',
    subtitle: 'Gliding fluted glass panels',
  },
  {
    id: 'hinged',
    label: 'Hinged Doors',
    subtitle: 'Full-height double doors',
  },
];

export const COMPARTMENT_CATALOG: CompartmentMeta[] = [
  {
    type: 'hanging',
    label: 'Hanging Rail',
    shortLabel: 'Hanging',
    description: 'Shirts, jackets & trousers',
    defaultHeight: 6,
    minHeight: 1,
    maxHeight: 14,
  },
  {
    type: 'shelves',
    label: 'Shelves',
    shortLabel: 'Shelves',
    description: 'Folded knits & denim',
    defaultHeight: 5,
    minHeight: 1,
    maxHeight: 14,
  },
  {
    type: 'drawers',
    label: 'Drawers',
    shortLabel: 'Drawers',
    description: 'Soft-close small storage',
    defaultHeight: 3,
    minHeight: 1,
    maxHeight: 12,
  },
  {
    type: 'shoes',
    label: 'Shoe Rack',
    shortLabel: 'Shoes',
    description: 'Angled footwear tiers',
    defaultHeight: 3,
    minHeight: 1,
    maxHeight: 12,
  },
  {
    type: 'bags',
    label: 'Bag Storage',
    shortLabel: 'Bags',
    description: 'Structured cubby niches',
    defaultHeight: 3,
    minHeight: 1,
    maxHeight: 12,
  },
  {
    type: 'accessories',
    label: 'Accessory Storage',
    shortLabel: 'Accessories',
    description: 'Watches, belts & trays',
    defaultHeight: 2,
    minHeight: 1,
    maxHeight: 10,
  },
];

export function getMaterialSpec(id: CabinetMaterialId): MaterialSpec {
  return CABINET_MATERIALS.find((m) => m.id === id) ?? CABINET_MATERIALS[0];
}

export function getInteriorSpec(id: CabinetInteriorId): InteriorSpec {
  return CABINET_INTERIORS.find((i) => i.id === id) ?? CABINET_INTERIORS[0];
}

export function getCompartmentMeta(type: CompartmentType): CompartmentMeta {
  return (
    COMPARTMENT_CATALOG.find((c) => c.type === type) ?? COMPARTMENT_CATALOG[0]
  );
}

export function createCompartmentId(): string {
  return `comp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const CABINET_TEMPLATES: CabinetTemplate[] = [
  {
    id: 'original-atelier',
    name: 'Original Atelier',
    subtitle: 'Classic 1-bay · Twin rails & shoe rack',
    design: {
      columns: 1,
      unitScaleCm: 10,
      material: 'matte-black',
      interior: 'cream',
      style: 'hinged',
      compartments: [
        { id: 'tpl_orig_1', type: 'hanging', bay: 0, heightUnits: 7 },
        { id: 'tpl_orig_2', type: 'hanging', bay: 0, heightUnits: 7 },
        { id: 'tpl_orig_3', type: 'shoes', bay: 0, heightUnits: 4 },
      ],
    },
  },
  {
    id: 'complete-dressing',
    name: 'Complete Dressing Cabinet',
    subtitle: 'Hanging, bags, shelves & drawers',
    design: {
      columns: 2,
      unitScaleCm: 10,
      material: 'natural-oak',
      interior: 'warm-beige',
      style: 'open',
      compartments: [
        { id: 'tpl_cd_1', type: 'hanging', bay: 0, heightUnits: 12 },
        { id: 'tpl_cd_2', type: 'shoes', bay: 0, heightUnits: 6 },
        { id: 'tpl_cd_3', type: 'bags', bay: 1, heightUnits: 5 },
        { id: 'tpl_cd_4', type: 'shelves', bay: 1, heightUnits: 6 },
        { id: 'tpl_cd_5', type: 'accessories', bay: 1, heightUnits: 3 },
        { id: 'tpl_cd_6', type: 'drawers', bay: 1, heightUnits: 4 },
      ],
    },
  },
  {
    id: 'minimal-wardrobe',
    name: 'Minimal Wardrobe',
    subtitle: 'Single bay · Rail, shelves & drawers',
    design: {
      columns: 1,
      unitScaleCm: 10,
      material: 'natural-oak',
      interior: 'cream',
      style: 'open',
      compartments: [
        { id: 'tpl_min_1', type: 'hanging', bay: 0, heightUnits: 9 },
        { id: 'tpl_min_2', type: 'shelves', bay: 0, heightUnits: 6 },
        { id: 'tpl_min_3', type: 'drawers', bay: 0, heightUnits: 3 },
      ],
    },
  },
  {
    id: 'double-hanging',
    name: 'Double Hanging Wardrobe',
    subtitle: 'Twin rails with lower shoe tier',
    design: {
      columns: 2,
      unitScaleCm: 10,
      material: 'walnut',
      interior: 'warm-beige',
      style: 'open',
      compartments: [
        { id: 'tpl_dh_1', type: 'hanging', bay: 0, heightUnits: 9 },
        { id: 'tpl_dh_2', type: 'hanging', bay: 0, heightUnits: 9 },
        { id: 'tpl_dh_3', type: 'hanging', bay: 1, heightUnits: 12 },
        { id: 'tpl_dh_4', type: 'shoes', bay: 1, heightUnits: 6 },
      ],
    },
  },
  {
    id: 'shelves-drawers',
    name: 'Shelves and Drawers',
    subtitle: 'Boutique folded & accessory archive',
    design: {
      columns: 2,
      unitScaleCm: 10,
      material: 'white-wood',
      interior: 'light-taupe',
      style: 'open',
      compartments: [
        { id: 'tpl_sd_1', type: 'shelves', bay: 0, heightUnits: 9 },
        { id: 'tpl_sd_2', type: 'drawers', bay: 0, heightUnits: 9 },
        { id: 'tpl_sd_3', type: 'bags', bay: 1, heightUnits: 6 },
        { id: 'tpl_sd_4', type: 'accessories', bay: 1, heightUnits: 3 },
        { id: 'tpl_sd_5', type: 'shoes', bay: 1, heightUnits: 9 },
      ],
    },
  },
  {
    id: 'empty-cabinet',
    name: 'Empty Cabinet',
    subtitle: 'Blank shell · Build from scratch',
    design: {
      columns: 2,
      unitScaleCm: 10,
      material: 'natural-oak',
      interior: 'warm-beige',
      style: 'open',
      compartments: [],
    },
  },
];

export const DEFAULT_CABINET_DESIGN: CabinetDesign = {
  ...CABINET_TEMPLATES[0].design,
  templateId: CABINET_TEMPLATES[0].id,
};
