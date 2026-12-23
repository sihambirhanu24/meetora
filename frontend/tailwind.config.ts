import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/features/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'var(--font-inter)',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
        mono: [
          'var(--font-jetbrains-mono)',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        // Official Meetora 5-color identity tokens
        midnight: 'hsl(var(--midnight-navy) / <alpha-value>)',
        'deep-blue': 'hsl(var(--deep-blue) / <alpha-value>)',
        ocean: 'hsl(var(--ocean-blue) / <alpha-value>)',
        ice: 'hsl(var(--ice-blue) / <alpha-value>)',
        cloud: 'hsl(var(--cloud-white) / <alpha-value>)',
        // Brand anchors
        navy: {
          DEFAULT: 'hsl(var(--brand-navy) / <alpha-value>)',
          elevated: 'hsl(var(--brand-navy-elevated) / <alpha-value>)',
        },
        // Semantic surfaces
        canvas: 'hsl(var(--bg-canvas) / <alpha-value>)',
        surface: {
          DEFAULT: 'hsl(var(--bg-surface) / <alpha-value>)',
          muted: 'hsl(var(--bg-surface-muted) / <alpha-value>)',
          elevated: 'hsl(var(--bg-surface-elevated) / <alpha-value>)',
        },
        // Semantic borders
        subtle: 'hsl(var(--border-subtle) / <alpha-value>)',
        strong: 'hsl(var(--border-strong) / <alpha-value>)',
        // Semantic text (used as text-ink-primary, text-ink-secondary, text-ink-muted)
        ink: {
          primary: 'hsl(var(--text-primary) / <alpha-value>)',
          secondary: 'hsl(var(--text-secondary) / <alpha-value>)',
          muted: 'hsl(var(--text-muted) / <alpha-value>)',
        },
        // Brand primary (Ocean / Deep Blue spectrum derived from official palette)
        primary: {
          DEFAULT: 'hsl(var(--primary) / <alpha-value>)',
          hover: 'hsl(var(--primary-hover) / <alpha-value>)',
          foreground: 'hsl(var(--primary-foreground) / <alpha-value>)',
          50: '#F6FAFD',
          100: '#E5F0F8',
          200: '#CFE2F1',
          300: '#B3CFE5',
          400: '#7FB0D4',
          500: '#4A7FA7',
          600: '#346890',
          700: '#244E74',
          800: '#1A3D63',
          900: '#11294A',
          950: '#0A1931',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent) / <alpha-value>)',
          foreground: 'hsl(var(--accent-foreground) / <alpha-value>)',
          soft: 'hsl(var(--accent-soft) / <alpha-value>)',
          'soft-foreground': 'hsl(var(--accent-soft-foreground) / <alpha-value>)',
        },
        // Semantic status tokens
        success: {
          DEFAULT: 'hsl(var(--status-success) / <alpha-value>)',
          soft: 'hsl(var(--status-success-soft) / <alpha-value>)',
          foreground: 'hsl(var(--status-success-foreground) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'hsl(var(--status-warning) / <alpha-value>)',
          soft: 'hsl(var(--status-warning-soft) / <alpha-value>)',
          foreground: 'hsl(var(--status-warning-foreground) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'hsl(var(--status-danger) / <alpha-value>)',
          hover: 'hsl(var(--status-danger-hover) / <alpha-value>)',
          soft: 'hsl(var(--status-danger-soft) / <alpha-value>)',
          foreground: 'hsl(var(--status-danger-foreground) / <alpha-value>)',
        },
        info: {
          DEFAULT: 'hsl(var(--status-info) / <alpha-value>)',
          soft: 'hsl(var(--status-info-soft) / <alpha-value>)',
          foreground: 'hsl(var(--status-info-foreground) / <alpha-value>)',
        },
        ring: 'hsl(var(--ring) / <alpha-value>)',
      },
      borderColor: {
        subtle: 'hsl(var(--border-subtle) / <alpha-value>)',
        strong: 'hsl(var(--border-strong) / <alpha-value>)',
      },
      borderRadius: {
        xs: 'var(--radius-xs)',
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        '2xl': 'var(--radius-2xl)',
      },
      boxShadow: {
        xs: 'var(--shadow-xs)',
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
        glow: 'var(--shadow-glow)',
      },
      backgroundImage: {
        'brand-gradient': 'var(--brand-gradient)',
        'accent-gradient': 'var(--accent-gradient)',
        'surface-glow': 'var(--surface-glow)',
      },
      spacing: {
        sidebar: 'var(--sidebar-width)',
        'sidebar-collapsed': 'var(--sidebar-width-collapsed)',
        header: 'var(--header-height)',
      },
      keyframes: {
        'radix-fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'radix-fade-out': {
          from: { opacity: '1' },
          to: { opacity: '0' },
        },
        'radix-pop-in': {
          from: { opacity: '0', transform: 'scale(0.96) translateY(-4px)' },
          to: { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'radix-pop-out': {
          from: { opacity: '1', transform: 'scale(1) translateY(0)' },
          to: { opacity: '0', transform: 'scale(0.97) translateY(-2px)' },
        },
        'skeleton-shimmer': {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
      },
      animation: {
        'radix-fade-in': 'radix-fade-in 160ms cubic-bezier(0.16, 1, 0.3, 1)',
        'radix-fade-out': 'radix-fade-out 120ms ease-out',
        'radix-pop-in': 'radix-pop-in 160ms cubic-bezier(0.16, 1, 0.3, 1)',
        'radix-pop-out': 'radix-pop-out 120ms ease-out',
        'skeleton-shimmer': 'skeleton-shimmer 1.8s ease-in-out infinite',
        'pulse-soft': 'pulse-soft 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}

export default config
