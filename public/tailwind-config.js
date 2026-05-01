tailwind.config = {
    darkMode: 'class',
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'sans-serif'],
                display: ['Outfit', 'sans-serif'],
                mono: ['JetBrains Mono', 'monospace'],
            },
            colors: {
                primary: '#2563EB',
                secondary: '#00D1FF',
                success: '#10B981',
                warning: '#F59E0B',
                error: '#EF4444',
                info: '#00D1FF',
                main: '#0F172A',
                ghost: '#F8FAFC',
                dim: '#94A3B8',
                muted: '#64748B',
                deep: '#0F0F1A',
                surface: '#161625',
            },
            boxShadow: {
                'neon': '0 0 25px rgba(139, 92, 246, 0.3)',
                'neon-blue': '0 0 25px rgba(0, 209, 255, 0.3)',
                'glass': '0 8px 32px 0 rgba(0, 0, 0, 0.5)',
            }
        }
    }
}
