import { ensureProjectEscrowAccounts, postEscrowEntry, writeAuditLog } from './escrow';
import type { AuthUser, SupportedCurrency, UserRole } from '../types';

export interface HubPersonaSpec {
  name: string;
  email: string;
  role: UserRole;
  avatarUrl: string;
}

export interface HubProjectPreset {
  id: string;
  code: string;
  city: string;
  title: string;
  siteAddress: string;
  currency: SupportedCurrency;
  coverImageUrl: string;
  personas: Record<UserRole, HubPersonaSpec>;
  milestones: Array<{
    sequenceNo: number;
    title: string;
    description: string;
    amountCents: number;
    status: 'released' | 'submitted' | 'in_progress' | 'draft';
    dueDate: string;
    photoUrl?: string;
    photoName?: string;
  }>;
  boq: Array<{
    code: string;
    category: string;
    description: string;
    qty: number;
    unit: string;
    unitPriceCents: number;
  }>;
  voTitle: string;
  voItemsText: string;
  voAmountCents: number;
  voSummary: string;
}

export const HUB_PROJECT_PRESETS: Record<string, HubProjectPreset> = {
  zurich: {
    id: 'zurich',
    code: 'BT-2026-ZH01',
    city: 'Zurich',
    title: 'Zurich Lakefront Penthouse Fit-Out',
    siteAddress: 'Site Ref: Seefeldstrasse 118, Zurich',
    currency: 'CHF',
    coverImageUrl: '/images/sites/site-02.jpg',
    personas: {
      client: { name: 'Lukas Meier', email: 'lukas.meier@buildtrust.io', role: 'client', avatarUrl: '/images/avatars/char-04.jpg' },
      contractor: { name: 'Jonas Keller', email: 'jonas.keller@buildtrust.io', role: 'contractor', avatarUrl: '/images/avatars/char-05.jpg' },
      mediator: { name: 'Clara Weber', email: 'clara.weber@buildtrust.io', role: 'mediator', avatarUrl: '/images/avatars/char-06.jpg' },
    },
    milestones: [
      {
        sequenceNo: 1,
        title: 'Acoustic Framing & Terrace Glazing Prep',
        description: 'Structural timber-steel acoustic partition framing and triple-glazed lakefront terrace rail prep.',
        amountCents: 2400000,
        status: 'released',
        dueDate: '2026-03-14',
        photoUrl: '/images/sites/site-01.jpg',
        photoName: 'zurich-penthouse-framing.jpg',
      },
      {
        sequenceNo: 2,
        title: 'Terrace Glass Installation & Hydronic Underfloor',
        description: 'Frameless structural terrace balustrade installation and hydronic radiant floor manifold testing.',
        amountCents: 4200000,
        status: 'submitted',
        dueDate: '2026-03-28',
        photoUrl: '/images/sites/site-02.jpg',
        photoName: 'zurich-glass-terrace-proof.jpg',
      },
      {
        sequenceNo: 3,
        title: 'Bespoke Oak Millwork & Smart KNX Lighting',
        description: 'Swiss-oak kitchen island, concealed wardrobe joinery, and KNX scene automation commissioning.',
        amountCents: 3800000,
        status: 'in_progress',
        dueDate: '2026-04-12',
        photoUrl: '/images/sites/site-07.jpg',
        photoName: 'zurich-oak-millwork.jpg',
      },
      {
        sequenceNo: 4,
        title: 'Penthouse Snag Inspection & Key Handover',
        description: 'Final SIA quality walkthrough, acoustic verification, and turnkey residence handover.',
        amountCents: 2400000,
        status: 'draft',
        dueDate: '2026-04-26',
      },
    ],
    boq: [
      { code: 'BOQ-01', category: 'Structural & Glazing', description: 'Acoustic framing and triple-glazed lakefront terrace installation', qty: 1, unit: 'lump sum', unitPriceCents: 4200000 },
      { code: 'BOQ-02', category: 'Hydronic & MEP', description: 'Underfloor hydronic heating manifold, concealed plumbing & KNX wiring', qty: 1, unit: 'lump sum', unitPriceCents: 3400000 },
      { code: 'BOQ-03', category: 'Bespoke Joinery', description: 'Custom brushed oak cabinetry, stone countertops, and recessed lighting', qty: 1, unit: 'lump sum', unitPriceCents: 5200000 },
    ],
    voTitle: 'Extra Terrace Glazing Crane & Weekend Surcharge',
    voItemsText: '1. Additional terrace glass crane lift & acoustic framing adjustment: CHF 4,500\n2. Weekend express supervision markup (35%): CHF 1,800',
    voAmountCents: 630000,
    voSummary: 'Overlap detected with locked BOQ-01 (Structural & Glazing) plus an unapproved 35% weekend supervision markup. Require itemized net-new documentation before client decision.',
  },
  london: {
    id: 'london',
    code: 'BT-2026-LDN2',
    city: 'London',
    title: 'Kensington Townhouse Restoration',
    siteAddress: 'Site Ref: Kensington Park Gardens, London',
    currency: 'GBP',
    coverImageUrl: '/images/sites/site-03.jpg',
    personas: {
      client: { name: 'Charlotte Davies', email: 'charlotte.davies@buildtrust.io', role: 'client', avatarUrl: '/images/avatars/char-07.jpg' },
      contractor: { name: 'Oliver Brooks', email: 'oliver.brooks@buildtrust.io', role: 'contractor', avatarUrl: '/images/avatars/char-08.jpg' },
      mediator: { name: 'Eleanor Grant', email: 'eleanor.grant@buildtrust.io', role: 'mediator', avatarUrl: '/images/avatars/char-09.jpg' },
    },
    milestones: [
      {
        sequenceNo: 1,
        title: 'Structural Steel RSJ & Load-Bearing Prep',
        description: 'Temporary propping, structural steel beam installation, and building control sign-off.',
        amountCents: 2500000,
        status: 'released',
        dueDate: '2026-03-12',
        photoUrl: '/images/sites/site-03.jpg',
        photoName: 'london-structural-steel.jpg',
      },
      {
        sequenceNo: 2,
        title: 'Heritage Plasterwork & First-Fix MEP',
        description: 'Lime plaster restoration, concealed copper plumbing, and Part-P electrical first-fix.',
        amountCents: 3500000,
        status: 'submitted',
        dueDate: '2026-03-26',
        photoUrl: '/images/sites/site-06.jpg',
        photoName: 'london-mep-firstfix.jpg',
      },
      {
        sequenceNo: 3,
        title: 'Herringbone Parquet & Marble Bathrooms',
        description: 'Engineered oak herringbone flooring and tanked Carrara marble bathroom fit-out.',
        amountCents: 3500000,
        status: 'in_progress',
        dueDate: '2026-04-10',
        photoUrl: '/images/sites/site-04.jpg',
        photoName: 'london-parquet-install.jpg',
      },
      {
        sequenceNo: 4,
        title: 'Final Joinery, Decorating & Handover',
        description: 'Bespoke shaker cabinetry, Farrow & Ball finish coats, and RICS handover inspection.',
        amountCents: 2000000,
        status: 'draft',
        dueDate: '2026-04-24',
      },
    ],
    boq: [
      { code: 'BOQ-01', category: 'Structural Steel', description: 'RSJ steelwork supply, crane hoist, and structural engineer sign-off', qty: 1, unit: 'lump sum', unitPriceCents: 3500000 },
      { code: 'BOQ-02', category: 'MEP & Waterproofing', description: 'Concealed copper plumbing, boiler upgrade, and bathroom tanking', qty: 1, unit: 'lump sum', unitPriceCents: 3800000 },
      { code: 'BOQ-03', category: 'Flooring & Joinery', description: 'Herringbone oak parquet, shaker kitchen, and heritage cornice finish', qty: 1, unit: 'lump sum', unitPriceCents: 4200000 },
    ],
    voTitle: 'Additional Structural Beam Propping & Steel Delivery',
    voItemsText: '1. Extra RSJ steel beam propping and engineer site call-out: GBP 3,400\n2. Priority weekend crane dispatch surcharge: GBP 1,200',
    voAmountCents: 460000,
    voSummary: 'Potential duplicate claim against locked BOQ-01 (Structural Steel lump sum) and unapproved weekend crane dispatch premium.',
  },
  paris: {
    id: 'paris',
    code: 'BT-2026-PAR3',
    city: 'Paris',
    title: 'Marais Heritage Apartment Renovation',
    siteAddress: 'Site Ref: Rue des Francs-Bourgeois, Paris',
    currency: 'EUR',
    coverImageUrl: '/images/sites/site-04.jpg',
    personas: {
      client: { name: 'Camille Laurent', email: 'camille.laurent@buildtrust.io', role: 'client', avatarUrl: '/images/avatars/char-10.jpg' },
      contractor: { name: 'Antoine Moreau', email: 'antoine.moreau@buildtrust.io', role: 'contractor', avatarUrl: '/images/avatars/char-11.jpg' },
      mediator: { name: 'Sophie Bernard', email: 'sophie.bernard@buildtrust.io', role: 'mediator', avatarUrl: '/images/avatars/char-12.jpg' },
    },
    milestones: [
      {
        sequenceNo: 1,
        title: 'Selective Strip-Out & Subfloor Leveling',
        description: 'Careful removal of non-structural partitions while preserving Haussmann moldings.',
        amountCents: 1800000,
        status: 'released',
        dueDate: '2026-03-11',
        photoUrl: '/images/sites/site-08.jpg',
        photoName: 'paris-ceiling-cove.jpg',
      },
      {
        sequenceNo: 2,
        title: 'Point de Hongrie Oak Parquet & Wet Areas',
        description: 'French oak chevron parquet installation and waterproofed stone shower enclosures.',
        amountCents: 2800000,
        status: 'submitted',
        dueDate: '2026-03-25',
        photoUrl: '/images/sites/site-04.jpg',
        photoName: 'paris-parquet-proof.jpg',
      },
      {
        sequenceNo: 3,
        title: 'Minimalist Kitchen & Concealed Lighting',
        description: 'Matte lacquer kitchen cabinetry, integrated appliances, and architectural cove lighting.',
        amountCents: 2400000,
        status: 'in_progress',
        dueDate: '2026-04-09',
        photoUrl: '/images/sites/site-09.jpg',
        photoName: 'paris-kitchen-install.jpg',
      },
      {
        sequenceNo: 4,
        title: 'Architectural Paint Finish & Handover',
        description: 'Lime-wash finish coats, brass hardware commissioning, and apartment handover.',
        amountCents: 1400000,
        status: 'draft',
        dueDate: '2026-04-22',
      },
    ],
    boq: [
      { code: 'BOQ-01', category: 'Strip-Out & Plaster', description: 'Partition strip-out, acoustic subfloor screed, and cornice restoration', qty: 1, unit: 'lump sum', unitPriceCents: 2200000 },
      { code: 'BOQ-02', category: 'Parquet & Stone', description: 'French oak parquet installation and marble wet-room waterproofing', qty: 1, unit: 'lump sum', unitPriceCents: 3200000 },
      { code: 'BOQ-03', category: 'Kitchen & Lighting', description: 'Custom kitchen millwork, stone worktop, and recessed LED dimming', qty: 1, unit: 'lump sum', unitPriceCents: 3000000 },
    ],
    voTitle: 'Extra Oak Parquet Acoustic Underlay & Cutting',
    voItemsText: '1. Acoustic underlay upgrade and parquet leveling screed: EUR 2,900\n2. Express delivery surcharge: EUR 750',
    voAmountCents: 365000,
    voSummary: 'Overlaps with locked BOQ-01 subfloor screed and BOQ-02 parquet installation. Clarify acoustic spec upgrade delta before client sign-off.',
  },
  moscow: {
    id: 'moscow',
    code: 'BT-2026-MOW4',
    city: 'Moscow',
    title: 'Khamovniki Architectural Residence',
    siteAddress: 'Site Ref: Prechistenka District, Moscow',
    currency: 'EUR',
    coverImageUrl: '/images/sites/site-15.jpg',
    personas: {
      client: { name: 'Elena Sokolova', email: 'elena.sokolova@buildtrust.io', role: 'client', avatarUrl: '/images/avatars/char-22.jpg' },
      contractor: { name: 'Dmitry Volkov', email: 'dmitry.volkov@buildtrust.io', role: 'contractor', avatarUrl: '/images/avatars/char-23.jpg' },
      mediator: { name: 'Sergei Petrov', email: 'sergei.petrov@buildtrust.io', role: 'mediator', avatarUrl: '/images/avatars/char-24.jpg' },
    },
    milestones: [
      {
        sequenceNo: 1,
        title: 'Neoclassical Plaster & Molding Restoration',
        description: 'Laser-leveled ceiling coffer restoration and acoustic wall preparation.',
        amountCents: 2000000,
        status: 'released',
        dueDate: '2026-03-13',
        photoUrl: '/images/sites/site-16.jpg',
        photoName: 'moscow-ceiling-molding.jpg',
      },
      {
        sequenceNo: 2,
        title: 'Bookmatched Marble Flooring & Underfloor Heating',
        description: 'Large-format marble slab installation with calibrated leveling clips and thermal testing.',
        amountCents: 3200000,
        status: 'submitted',
        dueDate: '2026-03-27',
        photoUrl: '/images/sites/site-15.jpg',
        photoName: 'moscow-marble-flooring.jpg',
      },
      {
        sequenceNo: 3,
        title: 'Architectural Glass Partitions & Walnut Millwork',
        description: 'Floor-to-ceiling bronze-framed acoustic glass partitions and custom walnut paneling.',
        amountCents: 2500000,
        status: 'in_progress',
        dueDate: '2026-04-11',
        photoUrl: '/images/sites/site-17.jpg',
        photoName: 'moscow-glass-partitions.jpg',
      },
      {
        sequenceNo: 4,
        title: 'Commissioning & Turnkey Handover',
        description: 'Climate control balancing, lighting scenes, and residence key handover.',
        amountCents: 1500000,
        status: 'draft',
        dueDate: '2026-04-25',
      },
    ],
    boq: [
      { code: 'BOQ-01', category: 'Plaster & Moldings', description: 'Ceiling molding restoration, skim coating, and acoustic framing', qty: 1, unit: 'lump sum', unitPriceCents: 2400000 },
      { code: 'BOQ-02', category: 'Marble & Heating', description: 'Large-format marble flooring and hydronic radiant floor circuits', qty: 1, unit: 'lump sum', unitPriceCents: 3600000 },
      { code: 'BOQ-03', category: 'Glass & Millwork', description: 'Acoustic glass partitions and custom walnut wall paneling', qty: 1, unit: 'lump sum', unitPriceCents: 3200000 },
    ],
    voTitle: 'Additional Marble Slab Polishing & Night Access Fee',
    voItemsText: '1. Extra marble slab cutting and leveling adhesive: EUR 3,100\n2. Night-shift access surcharge (30%): EUR 1,100',
    voAmountCents: 420000,
    voSummary: 'Marble slab installation and adhesive are already fixed under BOQ-02. Verify whether night-shift acceleration was requested in writing.',
  },
  shanghai: {
    id: 'shanghai',
    code: 'BT-2026-SHA5',
    city: 'Shanghai',
    title: "Jing'an Contemporary Loft",
    siteAddress: "Site Ref: West Nanjing Road, Jing'an, Shanghai",
    currency: 'USD',
    coverImageUrl: '/images/sites/site-12.jpg',
    personas: {
      client: { name: 'Mei-Ling Chen', email: 'meiling.chen@buildtrust.io', role: 'client', avatarUrl: '/images/avatars/char-13.jpg' },
      contractor: { name: 'Wei Zhang', email: 'wei.zhang@buildtrust.io', role: 'contractor', avatarUrl: '/images/avatars/char-14.jpg' },
      mediator: { name: 'Hao Lin', email: 'hao.lin@buildtrust.io', role: 'mediator', avatarUrl: '/images/avatars/char-15.jpg' },
    },
    milestones: [
      {
        sequenceNo: 1,
        title: 'High-Rise Loft Demolition & Structural Prep',
        description: 'Dust-contained strip-out, floor protection, and laser grid layout.',
        amountCents: 1600000,
        status: 'released',
        dueDate: '2026-03-10',
        photoUrl: '/images/sites/site-12.jpg',
        photoName: 'shanghai-loft-demolition.jpg',
      },
      {
        sequenceNo: 2,
        title: 'Smart-Home Electrical Panel & MEP Rough-In',
        description: 'Structured smart-home DB panel, concealed VRF HVAC ducts, and water filtration rough-in.',
        amountCents: 2800000,
        status: 'submitted',
        dueDate: '2026-03-24',
        photoUrl: '/images/sites/site-14.jpg',
        photoName: 'shanghai-smart-electrical.jpg',
      },
      {
        sequenceNo: 3,
        title: 'Custom Walnut Paneling & Compact Luxury Kitchen',
        description: 'Acoustic walnut wall slatting, sintered stone kitchen island, and integrated appliances.',
        amountCents: 2600000,
        status: 'in_progress',
        dueDate: '2026-04-08',
        photoUrl: '/images/sites/site-13.jpg',
        photoName: 'shanghai-walnut-paneling.jpg',
      },
      {
        sequenceNo: 4,
        title: 'Smart Commissioning & Handover',
        description: 'Home automation programming, air-quality certification, and turnkey handover.',
        amountCents: 1600000,
        status: 'draft',
        dueDate: '2026-04-21',
      },
    ],
    boq: [
      { code: 'BOQ-01', category: 'Demolition & Prep', description: 'High-rise dust-contained strip-out and protected floor preparation', qty: 1, unit: 'lump sum', unitPriceCents: 1800000 },
      { code: 'BOQ-02', category: 'Smart MEP', description: 'Smart-home DB electrical panel, VRF ductwork, and concealed plumbing', qty: 1, unit: 'lump sum', unitPriceCents: 3200000 },
      { code: 'BOQ-03', category: 'Walnut & Kitchen', description: 'Walnut wall paneling, sintered stone island, and concealed LEDs', qty: 1, unit: 'lump sum', unitPriceCents: 3600000 },
    ],
    voTitle: 'Extra Smart-Home Conduit Chasing & Weekend Crew',
    voItemsText: '1. Additional electrical conduit chasing and DB testing: USD 2,600\n2. Weekend overtime acceleration fee: USD 950',
    voAmountCents: 355000,
    voSummary: 'Electrical conduit and DB testing overlap locked BOQ-02 (Smart MEP). Request circuit diagram showing net-new points before approval.',
  },
  singapore: {
    id: 'singapore',
    code: 'BT-2026-SIN6',
    city: 'Singapore',
    title: 'Sentosa Villa Structural Framing & Interiors',
    siteAddress: 'Site Ref: Ocean Drive, Sentosa Cove, Singapore',
    currency: 'SGD',
    coverImageUrl: '/images/sites/site-19.jpg',
    personas: {
      client: { name: 'Grace Tan', email: 'grace.tan@buildtrust.io', role: 'client', avatarUrl: '/images/avatars/char-16.jpg' },
      contractor: { name: 'Daniel Lim', email: 'daniel.lim@buildtrust.io', role: 'contractor', avatarUrl: '/images/avatars/char-17.jpg' },
      mediator: { name: 'Rachel Ng', email: 'rachel.ng@buildtrust.io', role: 'mediator', avatarUrl: '/images/avatars/char-18.jpg' },
    },
    milestones: [
      {
        sequenceNo: 1,
        title: 'Tropical Concrete Villa Framing & Waterproofing',
        description: 'Architectural concrete framing, monsoon-grade terrace membrane, and drainage slope testing.',
        amountCents: 3600000,
        status: 'released',
        dueDate: '2026-03-11',
        photoUrl: '/images/sites/site-19.jpg',
        photoName: 'singapore-villa-framing.jpg',
      },
      {
        sequenceNo: 2,
        title: 'Cedar Timber Joinery & Architectural Screens',
        description: 'Kiln-dried cedar louver screens, ceiling timber slats, and marine-grade hardware.',
        amountCents: 4400000,
        status: 'submitted',
        dueDate: '2026-03-26',
        photoUrl: '/images/sites/site-20.jpg',
        photoName: 'singapore-cedar-joinery.jpg',
      },
      {
        sequenceNo: 3,
        title: 'Kitchen Fit-Out & Tropical Climate MEP',
        description: 'Dry/wet kitchen installation, dehumidified HVAC balancing, and landscape lighting.',
        amountCents: 3800000,
        status: 'in_progress',
        dueDate: '2026-04-12',
        photoUrl: '/images/sites/site-18.jpg',
        photoName: 'singapore-kitchen-fitout.jpg',
      },
      {
        sequenceNo: 4,
        title: 'BCA Compliance Check & Villa Handover',
        description: 'Final moisture/ponding certification, defect rectification, and handover.',
        amountCents: 2400000,
        status: 'draft',
        dueDate: '2026-04-28',
      },
    ],
    boq: [
      { code: 'BOQ-01', category: 'Structural & Waterproofing', description: 'Concrete villa framing and monsoon-grade terrace waterproofing', qty: 1, unit: 'lump sum', unitPriceCents: 4200000 },
      { code: 'BOQ-02', category: 'Cedar Joinery', description: 'Kiln-dried cedar timber screens, interior joinery, and marine hardware', qty: 1, unit: 'lump sum', unitPriceCents: 5200000 },
      { code: 'BOQ-03', category: 'Kitchen & Climate', description: 'Dry/wet kitchen cabinetry, stone tops, and HVAC commissioning', qty: 1, unit: 'lump sum', unitPriceCents: 4800000 },
    ],
    voTitle: 'Additional Terrace Waterproofing Coat & Timber Sealer',
    voItemsText: '1. Extra elastomeric waterproofing coat on pool terrace: SGD 4,200\n2. Urgent weekend site labor surcharge: SGD 1,400',
    voAmountCents: 560000,
    voSummary: 'Terrace waterproofing is included in locked BOQ-01. Verify whether additional area outside original terrace boundary is claimed.',
  },
  dubai: {
    id: 'dubai',
    code: 'BT-2026-DXB7',
    city: 'Dubai',
    title: 'Dubai Marina Sky-Villa Interior',
    siteAddress: 'Site Ref: Marina Gate Tower, Dubai Marina',
    currency: 'AED',
    coverImageUrl: '/images/sites/site-21.jpg',
    personas: {
      client: { name: 'Layla Al-Mansoor', email: 'layla.almansoor@buildtrust.io', role: 'client', avatarUrl: '/images/avatars/char-25.jpg' },
      contractor: { name: 'Tariq Haddad', email: 'tariq.haddad@buildtrust.io', role: 'contractor', avatarUrl: '/images/avatars/char-26.jpg' },
      mediator: { name: 'Nadia Karim', email: 'nadia.karim@buildtrust.io', role: 'mediator', avatarUrl: '/images/avatars/char-27.jpg' },
    },
    milestones: [
      {
        sequenceNo: 1,
        title: 'Travertine Feature Staircase & Structural Core',
        description: 'Cantilevered travertine stone staircase treads, steel stringer, and glass balustrade prep.',
        amountCents: 8500000,
        status: 'released',
        dueDate: '2026-03-10',
        photoUrl: '/images/sites/site-21.jpg',
        photoName: 'dubai-travertine-staircase.jpg',
      },
      {
        sequenceNo: 2,
        title: 'Pool Terrace Tiling & Architectural Lighting',
        description: 'Anti-slip porcelain sky-terrace tiling, drainage channels, and IP67 perimeter lighting.',
        amountCents: 9500000,
        status: 'submitted',
        dueDate: '2026-03-25',
        photoUrl: '/images/sites/site-22.jpg',
        photoName: 'dubai-pool-terrace.jpg',
      },
      {
        sequenceNo: 3,
        title: 'Bespoke Sky-Villa Lounge & Kitchen Island',
        description: 'Honed marble kitchen island, custom fluted joinery, and automated shading.',
        amountCents: 9500000,
        status: 'in_progress',
        dueDate: '2026-04-09',
        photoUrl: '/images/sites/site-29.jpg',
        photoName: 'dubai-skyvilla-interior.jpg',
      },
      {
        sequenceNo: 4,
        title: 'Turnkey Sky-Villa Handover',
        description: 'MEP commissioning, snag clearance, and keys handover.',
        amountCents: 6500000,
        status: 'draft',
        dueDate: '2026-04-24',
      },
    ],
    boq: [
      { code: 'BOQ-01', category: 'Travertine Staircase', description: 'Steel stringer, honed travertine treads, and glass balustrade', qty: 1, unit: 'lump sum', unitPriceCents: 10500000 },
      { code: 'BOQ-02', category: 'Terrace & Pool Finish', description: 'Anti-slip porcelain terrace paving and perimeter waterproofing', qty: 1, unit: 'lump sum', unitPriceCents: 11500000 },
      { code: 'BOQ-03', category: 'Luxury Millwork', description: 'Marble kitchen island, fluted paneling, and smart lighting scenes', qty: 1, unit: 'lump sum', unitPriceCents: 12000000 },
    ],
    voTitle: 'Extra Travertine Tread Sealer & Tower Hoist Overtime',
    voItemsText: '1. Travertine staircase stone sealing and edge honing: AED 14,500\n2. After-hours freight elevator overtime (35% markup): AED 6,500',
    voAmountCents: 2100000,
    voSummary: 'Travertine finishing overlaps BOQ-01 lump sum; after-hours freight markup requires documented tower management invoice.',
  },
  toronto: {
    id: 'toronto',
    code: 'BT-2026-YYZ9',
    city: 'Toronto',
    title: 'King West Open-Plan Loft',
    siteAddress: 'Site Ref: King Street West, Toronto',
    currency: 'CAD',
    coverImageUrl: '/images/sites/site-26.jpg',
    personas: {
      client: { name: 'Maya Patel', email: 'maya.patel@buildtrust.io', role: 'client', avatarUrl: '/images/avatars/char-28.jpg' },
      contractor: { name: "Liam O'Connor", email: 'liam.oconnor@buildtrust.io', role: 'contractor', avatarUrl: '/images/avatars/char-29.jpg' },
      mediator: { name: 'Hannah Brooks', email: 'hannah.brooks@buildtrust.io', role: 'mediator', avatarUrl: '/images/avatars/char-30.jpg' },
    },
    milestones: [
      {
        sequenceNo: 1,
        title: 'Exposed HVAC Ductwork & Drywall Framing',
        description: 'Spiral galvanized HVAC ductwork, acoustic stud framing, and ESA electrical rough-in.',
        amountCents: 2200000,
        status: 'released',
        dueDate: '2026-03-12',
        photoUrl: '/images/sites/site-26.jpg',
        photoName: 'toronto-loft-hvac-drywall.jpg',
      },
      {
        sequenceNo: 2,
        title: 'Glass Facade Partition & Acoustic Glazing',
        description: 'Black-steel architectural glass office partition and sound-rated perimeter glazing.',
        amountCents: 2800000,
        status: 'submitted',
        dueDate: '2026-03-26',
        photoUrl: '/images/sites/site-24.jpg',
        photoName: 'toronto-glass-partition.jpg',
      },
      {
        sequenceNo: 3,
        title: 'Custom Kitchen Island & White-Oak Millwork',
        description: 'Waterfall quartz kitchen island, white-oak cabinetry, and under-cabinet LEDs.',
        amountCents: 3000000,
        status: 'in_progress',
        dueDate: '2026-04-10',
        photoUrl: '/images/sites/site-25.jpg',
        photoName: 'toronto-kitchen-island.jpg',
      },
      {
        sequenceNo: 4,
        title: 'Final Inspection & Loft Handover',
        description: 'Municipal final inspection sign-off, deep clean, and turnkey handover.',
        amountCents: 1800000,
        status: 'draft',
        dueDate: '2026-04-24',
      },
    ],
    boq: [
      { code: 'BOQ-01', category: 'HVAC & Framing', description: 'Spiral HVAC ductwork, acoustic drywall framing, and ESA rough-in', qty: 1, unit: 'lump sum', unitPriceCents: 2800000 },
      { code: 'BOQ-02', category: 'Architectural Glazing', description: 'Black-steel acoustic glass partitions and perimeter glazing', qty: 1, unit: 'lump sum', unitPriceCents: 3200000 },
      { code: 'BOQ-03', category: 'Kitchen & Millwork', description: 'Waterfall quartz island, white-oak millwork, and lighting finish', qty: 1, unit: 'lump sum', unitPriceCents: 3800000 },
    ],
    voTitle: 'Extra Spiral HVAC Duct Rerouting & Overtime',
    voItemsText: '1. Spiral HVAC duct rerouting and drywall bulkhead framing: CAD 3,200\n2. Weekend rush installation surcharge: CAD 950',
    voAmountCents: 415000,
    voSummary: 'Spiral HVAC ductwork and framing are already included in locked BOQ-01. Confirm architectural change order before approving.',
  },
};

const NAIROBI_EMAIL_BY_ROLE: Record<UserRole, string> = {
  client: 'amina.hassan@buildtrust.io',
  contractor: 'abdi.farah@buildtrust.io',
  mediator: 'david.ochieng@buildtrust.io',
};

const NON_LOGINABLE_PREVIEW_HASH = 'preview-hub-account-no-password-auth';

export function getHubIdByProjectCode(projectCode: string | null | undefined): string {
  if (!projectCode) return 'zurich';
  if (projectCode === 'BT-2026-01') return 'nairobi';
  for (const preset of Object.values(HUB_PROJECT_PRESETS)) {
    if (preset.code === projectCode) return preset.id;
  }
  return 'zurich';
}

async function ensureSingleHubUser(
  db: D1Database,
  spec: HubPersonaSpec,
  nowIso: string
): Promise<AuthUser | null> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO users (name, email, password_hash, role, avatar_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(spec.name, spec.email, NON_LOGINABLE_PREVIEW_HASH, spec.role, spec.avatarUrl, nowIso)
    .run();

  return db
    .prepare('SELECT id, name, email, role, avatar_url FROM users WHERE email = ?')
    .bind(spec.email)
    .first<AuthUser>();
}

async function ensureHubPersonasInDb(
  db: D1Database,
  preset: HubProjectPreset,
  nowIso: string
): Promise<Record<UserRole, AuthUser> | null> {
  const client = await ensureSingleHubUser(db, preset.personas.client, nowIso);
  const contractor = await ensureSingleHubUser(db, preset.personas.contractor, nowIso);
  const mediator = await ensureSingleHubUser(db, preset.personas.mediator, nowIso);
  if (!client || !contractor || !mediator) return null;
  return { client, contractor, mediator };
}

async function syncHubProjectMemberships(
  db: D1Database,
  projectId: number,
  personas: Record<UserRole, AuthUser>,
  nowIso: string
): Promise<void> {
  // Replace any legacy placeholder memberships (user IDs 1,2,3) with this hub's actual People In Charge
  await db.batch([
    db
      .prepare('DELETE FROM project_members WHERE project_id = ? AND user_id IN (1, 2, 3)')
      .bind(projectId),
    db
      .prepare(
        `INSERT OR IGNORE INTO project_members (project_id, user_id, role, joined_at) VALUES (?, ?, 'client', ?)`
      )
      .bind(projectId, personas.client.id, nowIso),
    db
      .prepare(
        `INSERT OR IGNORE INTO project_members (project_id, user_id, role, joined_at) VALUES (?, ?, 'contractor', ?)`
      )
      .bind(projectId, personas.contractor.id, nowIso),
    db
      .prepare(
        `INSERT OR IGNORE INTO project_members (project_id, user_id, role, joined_at) VALUES (?, ?, 'mediator', ?)`
      )
      .bind(projectId, personas.mediator.id, nowIso),
    db
      .prepare(
        `UPDATE evidence_files
         SET uploaded_by = ?
         WHERE uploaded_by = 2
           AND milestone_id IN (SELECT id FROM milestones WHERE project_id = ?)`
      )
      .bind(personas.contractor.id, projectId),
  ]);
}

async function seedHubMilestonesAndLedger(
  db: D1Database,
  projectId: number,
  preset: HubProjectPreset,
  contractorId: number,
  nowIso: string
): Promise<number | null> {
  const milestoneRows = await db
    .prepare(
      'SELECT id, sequence_no, amount_cents, title, status FROM milestones WHERE project_id = ? ORDER BY sequence_no ASC'
    )
    .bind(projectId)
    .all<{ id: number; sequence_no: number; amount_cents: number; title: string; status: string }>();

  const mRows = milestoneRows.results || [];
  const evidenceStmts: D1PreparedStatement[] = [];
  const escrowEntries: Array<Parameters<typeof postEscrowEntry>[1]> = [];

  for (const mRow of mRows) {
    const spec = preset.milestones.find((s) => s.sequenceNo === mRow.sequence_no);
    if (spec?.photoUrl) {
      const storageKey = `seed/hub-${preset.id}/m${mRow.sequence_no}-${mRow.id}.jpg`;
      evidenceStmts.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO evidence_files
              (milestone_id, uploaded_by, storage_key, original_name, mime_type, size_bytes, sha256_hash, captured_at, gps_note, preview_image_url, created_at)
             VALUES (?, ?, ?, ?, 'image/jpeg', 32400, ?, ?, ?, ?, ?)`
          )
          .bind(
            mRow.id,
            contractorId,
            storageKey,
            spec.photoName ?? `${preset.id}-stage-${mRow.sequence_no}.jpg`,
            `${preset.id.padEnd(16, '0')}a1b2c3d4e5f60718293a4b5c6d7e8f01a2b3c4d5e6f70819`,
            nowIso,
            `${preset.siteAddress} — ${spec.title}`,
            spec.photoUrl,
            nowIso
          )
      );
    }

    if (mRow.status === 'released' || mRow.status === 'submitted' || mRow.status === 'in_progress') {
      escrowEntries.push({
        projectId,
        reference: `JRN-${preset.code}-F${mRow.sequence_no}`,
        idempotencyKey: `hub-seed-fund-${preset.code}-m${mRow.sequence_no}`,
        description: `Escrow deposit for Milestone ${mRow.sequence_no}: ${mRow.title}`,
        lines: [
          { accountCode: 'PLATFORM_HOLD', debitCents: mRow.amount_cents, creditCents: 0 },
          { accountCode: 'CLIENT_ESCROW', debitCents: 0, creditCents: mRow.amount_cents },
        ],
      });
    }

    if (mRow.status === 'released') {
      escrowEntries.push({
        projectId,
        reference: `JRN-${preset.code}-R${mRow.sequence_no}`,
        idempotencyKey: `hub-seed-release-${preset.code}-m${mRow.sequence_no}`,
        description: `Client escrow release for Milestone ${mRow.sequence_no}: ${mRow.title}`,
        lines: [
          { accountCode: 'CLIENT_ESCROW', debitCents: mRow.amount_cents, creditCents: 0 },
          { accountCode: 'CONTRACTOR_PAYABLE', debitCents: 0, creditCents: mRow.amount_cents },
        ],
      });
    }
  }

  if (evidenceStmts.length > 0) {
    await db.batch(evidenceStmts);
  }
  await escrowEntries.reduce<Promise<unknown>>(
    (chain, entry) => chain.then(() => postEscrowEntry(db, entry)),
    Promise.resolve()
  );
  return mRows[1]?.id ?? null;
}

export interface EnsureHubProjectResult {
  projectId: number;
  hubId: string;
  user: AuthUser | null;
}

/**
 * Ensures the selected international hub project and its real People In Charge exist in D1
 * with full BOQ, milestones, site photos, AI Scope Review, and balanced double-entry escrow ledger.
 */
export async function ensureHubProjectAndPersonaInDb(
  db: D1Database,
  hubId: string | undefined,
  role: UserRole
): Promise<EnsureHubProjectResult> {
  const normalizedHub = hubId && (hubId === 'nairobi' || HUB_PROJECT_PRESETS[hubId]) ? hubId : 'zurich';

  if (normalizedHub === 'nairobi') {
    const nairobiUser = await db
      .prepare('SELECT id, name, email, role, avatar_url FROM users WHERE email = ?')
      .bind(NAIROBI_EMAIL_BY_ROLE[role])
      .first<AuthUser>();
    return { projectId: 1, hubId: 'nairobi', user: nairobiUser ?? null };
  }

  const preset = HUB_PROJECT_PRESETS[normalizedHub];
  const nowIso = new Date().toISOString();
  const personas = await ensureHubPersonasInDb(db, preset, nowIso);
  if (!personas) {
    return { projectId: 1, hubId: normalizedHub, user: null };
  }

  const existing = await db
    .prepare('SELECT id FROM projects WHERE code = ?')
    .bind(preset.code)
    .first<{ id: number }>();

  if (existing) {
    await syncHubProjectMemberships(db, existing.id, personas, nowIso);
    return { projectId: existing.id, hubId: normalizedHub, user: personas[role] };
  }

  const totalCents = preset.milestones.reduce((sum, m) => sum + m.amountCents, 0);

  await db
    .prepare(
      `INSERT OR IGNORE INTO projects (code, title, site_address, currency, total_contract_cents, status, cover_image_url, created_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`
    )
    .bind(
      preset.code,
      preset.title,
      preset.siteAddress,
      preset.currency,
      totalCents,
      preset.coverImageUrl,
      nowIso
    )
    .run();

  const created = await db
    .prepare('SELECT id FROM projects WHERE code = ?')
    .bind(preset.code)
    .first<{ id: number }>();

  if (!created) return { projectId: 1, hubId: normalizedHub, user: personas[role] };
  const projectId = created.id;

  await syncHubProjectMemberships(db, projectId, personas, nowIso);
  await ensureProjectEscrowAccounts(db, projectId, preset.currency);

  await db.batch(
    preset.boq.map((b) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO boq_items (project_id, item_code, category, description, quantity, unit, unit_price_cents, locked_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(projectId, b.code, b.category, b.description, b.qty, b.unit, b.unitPriceCents, nowIso)
    )
  );

  await db.batch(
    preset.milestones.map((m) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO milestones (project_id, sequence_no, title, description, amount_cents, status, due_date, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(projectId, m.sequenceNo, m.title, m.description, m.amountCents, m.status, m.dueDate, nowIso)
    )
  );

  const secondMilestoneId = await seedHubMilestonesAndLedger(
    db,
    projectId,
    preset,
    personas.contractor.id,
    nowIso
  );

  const voNumber = `VO-${preset.code}-01`;
  await db
    .prepare(
      `INSERT OR IGNORE INTO variation_orders (project_id, milestone_id, vo_number, title, line_items_text, requested_cents, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'awaiting_client', ?)`
    )
    .bind(projectId, secondMilestoneId, voNumber, preset.voTitle, preset.voItemsText, preset.voAmountCents, nowIso)
    .run();

  const voRow = await db
    .prepare('SELECT id FROM variation_orders WHERE vo_number = ?')
    .bind(voNumber)
    .first<{ id: number }>();

  if (voRow) {
    const flags = [
      {
        type: 'duplicate_item',
        severity: 'high',
        boq_item_code: 'BOQ-01',
        title: `Overlap with Locked ${preset.boq[0]?.category ?? 'Baseline'} Scope`,
        detail: `Core works claimed in ${voNumber} overlap with locked contract item BOQ-01.`,
      },
      {
        type: 'markup_anomaly',
        severity: 'medium',
        boq_item_code: null,
        title: 'Unapproved Overtime / Urgency Premium',
        detail: 'Surcharge percentage requires prior written acceleration approval from the client.',
      },
    ];
    await db
      .prepare(
        `INSERT OR IGNORE INTO ai_scope_reviews (variation_order_id, provider, model, risk_level, flags_json, summary, raw_verified, created_at)
         VALUES (?, 'Cloudflare Workers AI', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'high', ?, ?, 1, ?)`
      )
      .bind(voRow.id, JSON.stringify(flags), preset.voSummary, nowIso)
      .run();
  }

  await writeAuditLog(db, {
    projectId,
    actorId: personas.client.id,
    action: 'project.initialized',
    subjectType: 'project',
    subjectId: projectId,
    ipAddress: '198.51.100.10',
    meta: { code: preset.code, city: preset.city, currency: preset.currency },
  });

  return { projectId, hubId: normalizedHub, user: personas[role] };
}
