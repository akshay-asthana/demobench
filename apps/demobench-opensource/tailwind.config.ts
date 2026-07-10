import type { Config } from 'tailwindcss';
import { demobenchPreset } from '@demobench/ui/tailwind-preset';

export default {
  presets: [demobenchPreset as Config],
  content: [
    './src/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
    '../../packages/renderer/src/**/*.{ts,tsx}',
  ],
} satisfies Config;
