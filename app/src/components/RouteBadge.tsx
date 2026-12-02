interface RouteBadgeProps {
  name: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
}

export function RouteBadge({ name, color, size = 'md' }: RouteBadgeProps) {
  const sizes = {
    sm: { minWidth: 24, height: 20, fontSize: 11.5, padding: '0 6px', borderRadius: 6.5 },
    md: { minWidth: 30, height: 24, fontSize: 13, padding: '0 8px', borderRadius: 8 },
    lg: { minWidth: 36, height: 28, fontSize: 14.5, padding: '0 10px', borderRadius: 9 },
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
        background: `linear-gradient(180deg, ${color} 0%, ${color}dd 100%)`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.32), 0 3px 10px ${color}45`,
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
