/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Light theme
        'paper': 'rgb(var(--paper-rgb) / <alpha-value>)',
        'paper-surface': '#ffffff',
        'paper-elevated': '#f5f5f5',
        'ink': 'rgb(var(--ink-rgb) / <alpha-value>)',
        'ink-secondary': '#6f675e',
        'ink-tertiary': '#a39d94',
        'accent': 'rgb(var(--accent-rgb) / <alpha-value>)',
        'accent-hover': 'rgb(var(--accent-hover-rgb) / <alpha-value>)',
        'border-light': '#e5dfd6',
        
        // Dark theme
        'dark-bg': '#1a1816',
        'dark-surface': '#2a2622',
        'dark-elevated': '#3a3632',
        'dark-text': 'rgb(var(--dark-text-rgb) / <alpha-value>)',
        'dark-text-secondary': '#b8b2a7',
        'dark-text-tertiary': '#8a8074',
        'dark-accent': 'rgb(var(--dark-accent-rgb) / <alpha-value>)',
        'dark-accent-hover': 'rgb(var(--dark-accent-hover-rgb) / <alpha-value>)',
        'dark-border': '#3a3632',
        
        // Sepia theme
        'sepia-bg': '#f4ecd8',
        'sepia-surface': '#faf6e9',
        'sepia-text': 'rgb(var(--sepia-text-rgb) / <alpha-value>)',
        'sepia-text-secondary': '#6b5d47',
        'sepia-accent': '#a0826d',
      },
      fontFamily: {
        'serif': ['Palatino Linotype', 'Palatino', 'Georgia', 'Times New Roman', 'serif'],
        'sans': ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
        'mono': ['Cascadia Mono', 'Fira Code', 'JetBrains Mono', 'Consolas', 'Monaco', 'Courier New', 'monospace'],
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
        '100': '25rem',
        '112': '28rem',
        '128': '32rem',
      },
    },
  },
  plugins: [],
  darkMode: 'class',
}
