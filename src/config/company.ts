export type PublicProjectStatus =
  | 'Planning'
  | 'Ongoing'
  | 'Completed'
  | 'Suspended';

export type ServiceIconKey =
  | 'building'
  | 'hardhat'
  | 'route'
  | 'compass'
  | 'layers'
  | 'landmark'
  | 'hammer'
  | 'clipboard'
  | 'zap'
  | 'droplets'
  | 'paintbrush'
  | 'briefcase'
  | 'network'
  | 'wrench';

export type ServiceCategory =
  | 'Core Build'
  | 'Engineering & Design'
  | 'MEP & Finishing'
  | 'Advisory & Upkeep';

export interface ServiceItem {
  slug: string;
  title: string;
  summary: string;
  icon: ServiceIconKey;
  category: ServiceCategory;
  overview: string;
  deliverables: readonly string[];
  idealFor: string;
}

export interface PublicProject {
  slug: string;
  title: string;
  location: string;
  category: string;
  clientLabel?: string; // Non-confidential public reference only
  description: string;
  photoUrls: string[];
  status: PublicProjectStatus;
  startDate?: string;
  completionDate?: string;
  featured: boolean;
}

export interface CompanyStat {
  label: string;
  value: string | null; // Null until verified company figures are supplied
  note: string;
}

export interface Testimonial {
  id: string;
  quote: string;
  author: string;
  role: string;
  organization: string;
}

export interface TeamMember {
  id: string;
  name: string;
  title: string;
  department: string;
  bio: string;
}

export interface CareerOpening {
  id: string;
  title: string;
  department: string;
  location: string;
  employmentType: string;
  summary: string;
}

/**
 * Official public contact details.
 * Empty fields are automatically omitted from public pages until populated.
 */
export const COMPANY_CONTACT = {
  email: '',
  phone: '',
  address: '',
  officeHours: '',
} as const;

export const SERVICE_CATEGORY_ORDER: readonly ServiceCategory[] = [
  'Core Build',
  'Engineering & Design',
  'MEP & Finishing',
  'Advisory & Upkeep',
] as const;

/**
 * Official 14 Eight&Eight construction & engineering disciplines.
 */
export const COMPANY_SERVICES: readonly ServiceItem[] = [
  {
    slug: 'general-building-construction',
    title: 'General Building Construction',
    summary: 'End-to-end execution of residential, commercial, and institutional building works.',
    icon: 'building',
    category: 'Core Build',
    overview:
      'Complete ground-up construction managed from site setting-out and substructure works through roofing, services coordination, and final handover.',
    deliverables: [
      'Site setting-out, excavation & reinforced foundations',
      'Superstructure blockwork, columns, beams & slabs',
      'Roofing, waterproofing & external envelope works',
      'Supervised progress reports & snag-free handover',
    ],
    idealFor: 'Homeowners, commercial developers, schools & corporate facilities',
  },
  {
    slug: 'civil-engineering',
    title: 'Civil Engineering',
    summary: 'Site grading, drainage, foundations, and core civil engineering delivery.',
    icon: 'hardhat',
    category: 'Engineering & Design',
    overview:
      'Durable earthworks, concrete engineering, stormwater management, and retaining structures built to withstand local soil and environmental loads.',
    deliverables: [
      'Site preparation, grading & soil compaction',
      'Reinforced concrete slabs, culverts & retaining walls',
      'Stormwater drainage & erosion control works',
      'Field quality checks & concrete testing coordination',
    ],
    idealFor: 'Estates, industrial sites, commercial plots & municipal upgrades',
  },
  {
    slug: 'road-construction',
    title: 'Road Construction',
    summary: 'Roadway earthworks, pavement engineering, surfacing, and drainage channels.',
    icon: 'route',
    category: 'Core Build',
    overview:
      'Structured roadway construction covering sub-base preparation, kerb installation, paved or asphalt surfacing, and side drainage for lasting access.',
    deliverables: [
      'Earthworks, sub-grade stabilization & stone base',
      'Asphalt, interlocking paving, or rigid concrete surfacing',
      'Road kerbs, side drains & culvert crossings',
      'Access grading, shoulders & finishing works',
    ],
    idealFor: 'Residential estates, private access roads, warehouses & developments',
  },
  {
    slug: 'architectural-design',
    title: 'Architectural Design',
    summary: 'Functional space planning, concept development, and detailed architectural drawings.',
    icon: 'compass',
    category: 'Engineering & Design',
    overview:
      'Practical, buildable architectural designs tailored to your plot, ventilation, natural light, budget, and intended daily use.',
    deliverables: [
      'Concept layouts, floor plans & space optimization',
      'Elevations, cross-sections & 3D visual direction',
      'Working drawings coordinated for construction',
      'Material & finish specification schedules',
    ],
    idealFor: 'New builds, extensions, commercial spaces & property redevelopments',
  },
  {
    slug: 'structural-engineering',
    title: 'Structural Engineering',
    summary: 'Structural analysis, load design, reinforcement detailing, and integrity assessments.',
    icon: 'layers',
    category: 'Engineering & Design',
    overview:
      'Safe, efficient structural systems engineered to match soil conditions and architectural requirements while preventing over-design waste.',
    deliverables: [
      'Foundation, beam, column & slab load calculations',
      'Detailed reinforcement bar bending & layout drawings',
      'Structural assessments for renovations & extensions',
      'Site reinforcement & formwork verification visits',
    ],
    idealFor: 'Multi-storey buildings, renovations, structural audits & heavy loads',
  },
  {
    slug: 'property-development',
    title: 'Property Development',
    summary: 'Coordinated planning, build execution, and delivery for property development assets.',
    icon: 'landmark',
    category: 'Core Build',
    overview:
      'Turnkey execution support for landowners and investors developing residential units, apartments, or commercial properties from concept to completion.',
    deliverables: [
      'Feasibility, scope & phased development planning',
      'Integrated design, costing & build coordination',
      'Multi-unit construction & infrastructure tie-ins',
      'Completion quality walkthrough & asset readiness',
    ],
    idealFor: 'Private investors, joint-venture partners & residential developers',
  },
  {
    slug: 'renovation-and-remodelling',
    title: 'Renovation and Remodelling',
    summary: 'Targeted structural upgrades, spatial reconfiguration, and modernizing existing buildings.',
    icon: 'hammer',
    category: 'Core Build',
    overview:
      'Transform ageing residential or commercial properties through safe structural alterations, waterproofing, new layouts, and contemporary finishes.',
    deliverables: [
      'Existing-condition inspection & strip-out planning',
      'Internal wall modifications & structural support',
      'Roof, facade, kitchen, bath & floor upgrades',
      'Minimal-disruption phased scheduling & clean handover',
    ],
    idealFor: 'Homeowners, corporate offices, retail spaces & landlords',
  },
  {
    slug: 'project-management',
    title: 'Project Management',
    summary: 'Schedule control, site coordination, inspection tracking, and progress reporting.',
    icon: 'clipboard',
    category: 'Advisory & Upkeep',
    overview:
      'Structured oversight that keeps budgets, contractors, material deliveries, safety protocols, and milestones moving cleanly in one direction.',
    deliverables: [
      'Work program scheduling & milestone tracking',
      'Subcontractor coordination & daily site monitoring',
      'Material control, delivery verification & cost tracking',
      'Documented photo logs & periodic client status reports',
    ],
    idealFor: 'Busy owners, diaspora clients, corporate teams & multi-trade builds',
  },
  {
    slug: 'electrical-installation',
    title: 'Electrical Installation',
    summary: 'Power distribution, lighting systems, wiring, and safety-compliant electrical setups.',
    icon: 'zap',
    category: 'MEP & Finishing',
    overview:
      'Safe, neatly routed electrical infrastructure sized for modern loads, backup power integration, lighting efficiency, and long-term serviceability.',
    deliverables: [
      'Conduit piping, cabling & main distribution boards',
      'Interior, exterior & security lighting setups',
      'Earthing, surge protection & load balancing',
      'Continuity, insulation & functional safety testing',
    ],
    idealFor: 'New buildings, renovations, commercial offices & power upgrades',
  },
  {
    slug: 'plumbing',
    title: 'Plumbing',
    summary: 'Water supply piping, sanitary installations, drainage lines, and pressure testing.',
    icon: 'droplets',
    category: 'MEP & Finishing',
    overview:
      'Leak-free water supply, waste drainage, and sanitary installations designed for reliable pressure, easy maintenance, and clean wall finishes.',
    deliverables: [
      'Cold & hot water supply piping networks',
      'Sanitary ware installation & wet-area sealing',
      'Soil, waste & inspection chamber drainage lines',
      'Pressure testing prior to plastering & closing walls',
    ],
    idealFor: 'Residential homes, apartments, hotels, offices & commercial units',
  },
  {
    slug: 'interior-and-exterior-finishing',
    title: 'Interior and Exterior Finishing',
    summary: 'Plastering, tiling, painting, facades, and detailed architectural finishing.',
    icon: 'paintbrush',
    category: 'MEP & Finishing',
    overview:
      'Detail-driven surface preparation and finishing work that gives every structure clean lines, crisp joints, weather protection, and lasting appeal.',
    deliverables: [
      'Internal & external plastering, screeding & POP ceilings',
      'Wall & floor tiling, stone cladding & paving details',
      'Weather-resistant exterior coatings & interior painting',
      'Doors, joinery coordination, railings & final detailing',
    ],
    idealFor: 'Handover-ready homes, luxury upgrades, showrooms & facades',
  },
  {
    slug: 'construction-consultancy',
    title: 'Construction Consultancy',
    summary: 'Technical advisory, buildability reviews, scope planning, and cost awareness.',
    icon: 'briefcase',
    category: 'Advisory & Upkeep',
    overview:
      'Independent engineering and project guidance before you break ground—helping you validate drawings, budgets, contractor scopes, and technical risks.',
    deliverables: [
      'Pre-construction site & buildability assessments',
      'BOQ preparation support & cost reasonableness reviews',
      'Scope definition & contractor evaluation advice',
      'Independent quality observation & defect reviews',
    ],
    idealFor: 'First-time builders, buyers, investors & facility planners',
  },
  {
    slug: 'infrastructure-development',
    title: 'Infrastructure Development',
    summary: 'Integrated utility, access, and public-works engineering infrastructure.',
    icon: 'network',
    category: 'Core Build',
    overview:
      'Coordinated estate and site-wide infrastructure uniting roads, drainage, utility corridors, perimeter security works, and shared engineering systems.',
    deliverables: [
      'Estate access networks, kerbs & hardstanding',
      'Perimeter fencing, gatehouses & external lighting',
      'Shared drainage & utility ducting coordination',
      'Phased commissioning & site handover documentation',
    ],
    idealFor: 'Gated communities, commercial parks, institutions & campuses',
  },
  {
    slug: 'building-maintenance',
    title: 'Building Maintenance',
    summary: 'Preventive inspections, corrective repairs, and ongoing facility upkeep.',
    icon: 'wrench',
    category: 'Advisory & Upkeep',
    overview:
      'Responsive corrective repairs and planned preventive care that protect property value, stop small defects from escalating, and reduce downtime.',
    deliverables: [
      'Routine structural, roof & dampness inspections',
      'Electrical, plumbing & masonry corrective repairs',
      'External repainting, sealing & drainage clearing',
      'Documented work orders & maintenance checklists',
    ],
    idealFor: 'Commercial buildings, residential estates, landlords & corporate offices',
  },
] as const;

export const WHY_CHOOSE_ITEMS = [
  {
    title: 'Unified Operational Oversight',
    description:
      'Every project moves through a structured chain from dedicated on-site supervision through project controls to executive review.',
  },
  {
    title: 'Disciplined Site Inspections',
    description:
      'Daily work targets, site diaries, photo documentation, and checklist-driven inspections protect build quality at every stage.',
  },
  {
    title: 'Transparent Commercial Controls',
    description:
      'Itemized quotation breakdowns, formal invoicing, and milestone payment records keep costs clear and predictable.',
  },
  {
    title: 'Multi-Disciplinary Capability',
    description:
      'Fourteen coordinated services span design, civil and structural engineering, construction, MEP, finishing, and maintenance.',
  },
] as const;

/**
 * Populate verified figures only — homepage stats section displays automatically
 * once at least 3 verified values are filled in.
 */
export const COMPANY_STATS: readonly CompanyStat[] = [
  {
    label: 'Completed Projects',
    value: null,
    note: 'Verified handover count',
  },
  {
    label: 'Ongoing Builds',
    value: null,
    note: 'Active supervised sites',
  },
  {
    label: 'Core Disciplines',
    value: String(COMPANY_SERVICES.length),
    note: 'Construction & engineering services',
  },
  {
    label: 'Years in Operation',
    value: null,
    note: 'Confirmed operating history',
  },
] as const;

/**
 * Populate with verified company records only.
 * Never add fictional projects, clients, quotes, team members, or job listings.
 */
export const PUBLIC_PROJECTS: readonly PublicProject[] = [];
export const CLIENT_TESTIMONIALS: readonly Testimonial[] = [];
export const TEAM_MEMBERS: readonly TeamMember[] = [];
export const CAREER_OPENINGS: readonly CareerOpening[] = [];