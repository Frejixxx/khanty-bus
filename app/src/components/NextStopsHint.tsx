import { ArrowRight, CaretRight } from '@phosphor-icons/react';

export function parseNextStops(nextHint?: string, fallbackStops?: string[]): string[] {
  if (fallbackStops && fallbackStops.length > 0) {
    return fallbackStops;
  }
  if (!nextHint) return [];
  const clean = nextHint.replace(/^далее:\s*/i, '').trim();
  if (!clean) return [];
  return clean
    .split(/\s*(?:\u2192|\u2190|\u2194|или)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

interface NextStopsInlineProps {
  nextHint?: string;
  stops?: string[];
  maxStops?: number;
  prefix?: string;
  showLeadArrow?: boolean;
  wrap?: boolean;
}

export function NextStopsInline({
  nextHint,
  stops,
  maxStops = 2,
  prefix,
  showLeadArrow = false,
  wrap = false,
}: NextStopsInlineProps) {
  const list = parseNextStops(nextHint, stops).slice(0, maxStops);
  if (list.length === 0) return null;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        flexWrap: wrap ? 'wrap' : 'nowrap',
        gap: wrap ? '2px 4px' : 3,
        maxWidth: '100%',
        overflow: wrap ? 'visible' : 'hidden',
        whiteSpace: wrap ? 'normal' : 'nowrap',
      }}
    >
      {showLeadArrow && (
        <ArrowRight size={11} weight="bold" style={{ flexShrink: 0, opacity: 0.72 }} />
      )}
      {prefix && (
        <span style={{ flexShrink: 0 }}>{prefix}</span>
      )}
      {list.map((name, idx) => (
        <span
          key={`${name}-${idx}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
            minWidth: 0,
          }}
        >
          {idx > 0 && (
            <CaretRight size={10} weight="bold" style={{ flexShrink: 0, opacity: 0.55 }} />
          )}
          <span
            style={
              wrap
                ? undefined
                : {
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }
            }
          >
            {name}
          </span>
        </span>
      ))}
    </span>
  );
}
