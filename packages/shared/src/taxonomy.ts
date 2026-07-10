import { z } from 'zod';

/* -------------------------------------------------------------------------- */
/*                                 Difficulty                                  */
/* -------------------------------------------------------------------------- */

export const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert'] as const;
export const difficultySchema = z.enum(DIFFICULTIES);
export type Difficulty = z.infer<typeof difficultySchema>;

export const DIFFICULTY_META: Readonly<
  Record<Difficulty, { label: string; description: string; weight: number }>
> = {
  easy: { label: 'Easy', description: 'A competent model should one-shot this.', weight: 1 },
  medium: { label: 'Medium', description: 'Requires care, but no exotic technique.', weight: 2 },
  hard: { label: 'Hard', description: 'Separates frontier models from the pack.', weight: 3 },
  expert: { label: 'Expert', description: 'Most models fail outright.', weight: 4 },
};

/* -------------------------------------------------------------------------- */
/*                                 Categories                                  */
/* -------------------------------------------------------------------------- */

export const CATEGORIES = [
  'games',
  'productivity',
  'visualization',
  'education',
  'business',
  'creative',
  'utilities',
  'ui',
  'design',
] as const;
export const categorySchema = z.enum(CATEGORIES);
export type Category = z.infer<typeof categorySchema>;

export interface CategoryMeta {
  readonly slug: Category;
  readonly label: string;
  readonly description: string;
  /** Lucide icon name, resolved at the UI layer to keep this package DOM-free. */
  readonly icon: string;
}

export const CATEGORY_META: Readonly<Record<Category, CategoryMeta>> = {
  games: {
    slug: 'games',
    label: 'Games',
    description: 'Playable games and interactive toys built from a single file.',
    icon: 'Gamepad2',
  },
  productivity: {
    slug: 'productivity',
    label: 'Productivity',
    description: 'Tools that help people get work done faster.',
    icon: 'CheckSquare',
  },
  visualization: {
    slug: 'visualization',
    label: 'Visualization',
    description: 'Charts, graphs, and data made legible.',
    icon: 'BarChart3',
  },
  education: {
    slug: 'education',
    label: 'Education',
    description: 'Explainers, simulations, and teaching aids.',
    icon: 'GraduationCap',
  },
  business: {
    slug: 'business',
    label: 'Business',
    description: 'Dashboards, calculators, and commercial interfaces.',
    icon: 'Briefcase',
  },
  creative: {
    slug: 'creative',
    label: 'Creative',
    description: 'Generative art, music, and open-ended expression.',
    icon: 'Palette',
  },
  utilities: {
    slug: 'utilities',
    label: 'Utilities',
    description: 'Small sharp tools that do one thing well.',
    icon: 'Wrench',
  },
  ui: {
    slug: 'ui',
    label: 'UI',
    description: 'Components, layouts, and interaction patterns.',
    icon: 'LayoutGrid',
  },
  design: {
    slug: 'design',
    label: 'Design',
    description: 'Typography, colour, and visual craft.',
    icon: 'Brush',
  },
};

export const CATEGORY_LIST: readonly CategoryMeta[] = CATEGORIES.map((c) => CATEGORY_META[c]);

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

/* -------------------------------------------------------------------------- */
/*                                    Tags                                     */
/* -------------------------------------------------------------------------- */

export const TAGS = [
  'canvas',
  'svg',
  'animation',
  'css',
  'html',
  'javascript',
  'threejs',
  'dashboard',
  'landing-page',
  'game',
  'tool',
  'simulation',
  'interactive',
  'chart',
  'physics',
  'calculator',
] as const;
export const tagSchema = z.enum(TAGS);
export type Tag = z.infer<typeof tagSchema>;

export const TAG_LABELS: Readonly<Record<Tag, string>> = {
  canvas: 'Canvas',
  svg: 'SVG',
  animation: 'Animation',
  css: 'CSS',
  html: 'HTML',
  javascript: 'JavaScript',
  threejs: 'Three.js',
  dashboard: 'Dashboard',
  'landing-page': 'Landing Page',
  game: 'Game',
  tool: 'Tool',
  simulation: 'Simulation',
  interactive: 'Interactive',
  chart: 'Chart',
  physics: 'Physics',
  calculator: 'Calculator',
};

export const TAG_LIST: readonly { slug: Tag; label: string }[] = TAGS.map((slug) => ({
  slug,
  label: TAG_LABELS[slug],
}));

export function isTag(value: string): value is Tag {
  return (TAGS as readonly string[]).includes(value);
}
