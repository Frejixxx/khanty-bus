interface RouteBadgeProps {
  name: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
}

export function RouteBadge({ name, color, size = 'md' }: RouteBadgeProps) {
  const sizes = {
    sm: { minWidth: 23, height: 20, fontSize: 11.5, padding: '0 6px', borderRadius: 7 },
    md: { minWidth: 29, height: 24, fontSize: 13, padding: '0 8px', borderRadius: 8 },
    lg: { minWidth: 35, height: 28, fontSize: 14.5, padding: '0 10px', borderRadius: 9 },
  }[size];

  return (
    <span
      className="tabular"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        color: '#FFFFFF',
        background: `linear-gradient(180deg, ${color}eb 0%, ${color}cc 100%)`,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.24), 0 1px 3px rgba(0, 0, 0, 0.28)',
        letterSpacing: '-0.02em',
        lineHeight: 1,
        flexShrink: 0,
        ...sizes,
      }}
    >
      {name}
    </span>
  );
}
