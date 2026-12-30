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

export interface ServiceItem {
  slug: string;
  title: string;
  summary: string;
  icon: ServiceIconKey;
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
 * Contact details — keep empty strings until official Eight&Eight details
 * are supplied. Components render neutral "pending update" text when blank.
 */
export const COMPANY_CONTACT = {
  email: '',
  phone: '',
  address: '',
  officeHours: '',
} as const;

/**
 * Official 14 services from the Eight&Eight Master Blueprint (Section 5).
 * Will become editable via the management portal once Supabase tables connect.
 */
export const COMPANY_SERVICES: readonly ServiceItem[] = [
  {
    slug: 'general-building-construction',
    title: 'General Building Construction',
    summary: 'End-to-end execution of residential, commercial, and institutional building works.',
    icon: 'building',
  },
  {
    slug: 'civil-engineering',
    title: 'Civil Engineering',
    summary: 'Site grading, drainage, foundations, and core civil engineering delivery.',
    icon: 'hardhat',
  },
  {
    slug: 'road-construction',
    title: 'Road Construction',
    summary: 'Roadway earthworks, pavement engineering, surfacing, and drainage channels.',
    icon: 'route',
  },
  {
    slug: 'architectural-design',
    title: 'Architectural Design',
    summary: 'Functional space planning, concept development, and detailed architectural drawings.',
    icon: 'compass',
  },
  {
    slug: 'structural-engineering',
    title: 'Structural Engineering',
    summary: 'Structural analysis, load design, reinforcement detailing, and integrity assessments.',
    icon: 'layers',
  },
  {
    slug: 'property-development',
    title: 'Property Development',
    summary: 'Coordinated planning, build execution, and delivery for property development assets.',
    icon: 'landmark',
  },
  {
    slug: 'renovation-and-remodelling',
    title: 'Renovation and Remodelling',
    summary: 'Targeted structural upgrades, spatial reconfiguration, and modernizing existing buildings.',
    icon: 'hammer',
  },
  {
    slug: 'project-management',
    title: 'Project Management',
    summary: 'Schedule control, site coordination, inspection tracking, and progress reporting.',
    icon: 'clipboard',
  },
  {
    slug: 'electrical-installation',
    title: 'Electrical Installation',
    summary: 'Power distribution, lighting systems, wiring, and safety-compliant electrical setups.',
    icon: 'zap',
  },
  {
    slug: 'plumbing',
    title: 'Plumbing',
    summary: 'Water supply piping, sanitary installations, drainage lines, and pressure testing.',
    icon: 'droplets',
  },
  {
    slug: 'interior-and-exterior-finishing',
    title: 'Interior and Exterior Finishing',
    summary: 'Plastering, tiling, painting, facades, and detailed architectural finishing.',
    icon: 'paintbrush',
  },
  {
    slug: 'construction-consultancy',
    title: 'Construction Consultancy',
    summary: 'Technical advisory, buildability reviews, scope planning, and cost awareness.',
    icon: 'briefcase',
  },
  {
    slug: 'infrastructure-development',
    title: 'Infrastructure Development',
    summary: 'Integrated utility, access, and public-works engineering infrastructure.',
    icon: 'network',
  },
  {
    slug: 'building-maintenance',
    title: 'Building Maintenance',
    summary: 'Preventive inspections, corrective repairs, and ongoing facility upkeep.',
    icon: 'wrench',
  },
] as const;

export const WHY_CHOOSE_ITEMS = [
  {
    title: 'Unified Operational Oversight',
    description:
      'Every project is monitored through a structured chain from field supervision through administration to executive review.',
  },
  {
    title: 'Disciplined Site Inspections',
    description:
      'Daily work targets, site diaries, photo documentation, and checklist-driven inspections maintain consistent field quality.',
  },
  {
    title: 'Transparent Commercial Controls',
    description:
      'Clear quotation breakdowns, formal invoicing, and verified payment records protect both client and company interests.',
  },
  {
    title: 'Multi-Disciplinary Capability',
    description:
      'Fourteen coordinated services span design, civil and structural engineering, construction, utilities, and maintenance.',
  },
] as const;

/**
 * Placeholder statistics — values intentionally remain null until verified
 * Eight&Eight company records are supplied (no invented figures).
 */
export const COMPANY_STATS: readonly CompanyStat[] = [
  {
    label: 'Completed Projects',
    value: null,
    note: 'Awaiting verified company count',
  },
  {
    label: 'Ongoing Builds',
    value: null,
    note: 'Will sync live from portal',
  },
  {
    label: 'Core Disciplines',
    value: String(COMPANY_SERVICES.length),
    note: 'Listed construction & engineering services',
  },
  {
    label: 'Years in Operation',
    value: null,
    note: 'Awaiting confirmed founding year',
  },
] as const;

/**
 * Populated from verified company data (and later Supabase public_project_content).
 * Never add fictional projects, clients, quotes, team members, or job listings.
 */
export const PUBLIC_PROJECTS: readonly PublicProject[] = [];
export const CLIENT_TESTIMONIALS: readonly Testimonial[] = [];
export const TEAM_MEMBERS: readonly TeamMember[] = [];
export const CAREER_OPENINGS: readonly CareerOpening[] = [];