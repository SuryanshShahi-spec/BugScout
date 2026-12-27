function encodeSvg(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createBrowserMockScreenshot(options: {
  url: string;
  title: string;
  status: 'pass' | 'fail' | 'warning' | 'before' | 'after';
  highlightLabel?: string;
  accent?: string;
}): string {
  const { url, title, status, highlightLabel, accent = '#3B82F6' } = options;
  const badgeColor =
    status === 'pass' || status === 'after'
      ? '#10B981'
      : status === 'fail' || status === 'before'
      ? '#EF4444'
      : '#F59E0B';
  const badgeText =
    status === 'pass'
      ? 'ASSERTION PASSED'
      : status === 'fail'
      ? 'DEFECT CAPTURED'
      : status === 'before'
      ? 'BEFORE FIX'
      : status === 'after'
      ? 'AFTER FIX · VERIFIED'
      : 'WARNING DETECTED';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0F172A"/>
        <stop offset="100%" stop-color="#090D16"/>
      </linearGradient>
    </defs>
    <rect width="960" height="540" fill="url(#bg)"/>
    <rect x="0" y="0" width="960" height="44" fill="#111827"/>
    <line x1="0" y1="44" x2="960" y2="44" stroke="#1F2937" stroke-width="1"/>
    <circle cx="22" cy="22" r="5.5" fill="#EF4444" opacity="0.85"/>
    <circle cx="40" cy="22" r="5.5" fill="#F59E0B" opacity="0.85"/>
    <circle cx="58" cy="22" r="5.5" fill="#10B981" opacity="0.85"/>
    <rect x="86" y="10" width="600" height="24" rx="6" fill="#0B0F19" stroke="#1F2937"/>
    <text x="102" y="26" font-family="Inter, monospace" font-size="11.5" fill="#94A3B8">${url}</text>
    <rect x="750" y="11" width="190" height="22" rx="11" fill="${badgeColor}" fill-opacity="0.16" stroke="${badgeColor}" stroke-opacity="0.5"/>
    <text x="845" y="26" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="600" fill="${badgeColor}">${badgeText}</text>

    <!-- App Header Mock -->
    <rect x="44" y="72" width="872" height="52" rx="10" fill="#111827" stroke="#1F2937"/>
    <rect x="64" y="88" width="24" height="20" rx="5" fill="${accent}"/>
    <rect x="98" y="92" width="110" height="12" rx="4" fill="#E2E8F0" opacity="0.85"/>
    <rect x="520" y="92" width="60" height="10" rx="4" fill="#475569"/>
    <rect x="598" y="92" width="60" height="10" rx="4" fill="#475569"/>
    <rect x="676" y="92" width="60" height="10" rx="4" fill="#475569"/>
    <rect x="796" y="84" width="100" height="28" rx="6" fill="${accent}"/>
    <text x="846" y="102" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="600" fill="#FFFFFF">Continue</text>

    <!-- Main Content Mock -->
    <rect x="44" y="148" width="560" height="340" rx="12" fill="#111827" stroke="#1F2937"/>
    <text x="72" y="188" font-family="Inter, sans-serif" font-size="20" font-weight="600" fill="#F1F5F9">${title}</text>
    <rect x="72" y="206" width="380" height="10" rx="4" fill="#334155"/>
    <rect x="72" y="226" width="290" height="10" rx="4" fill="#334155" opacity="0.7"/>

    <rect x="72" y="262" width="504" height="44" rx="8" fill="#0B0F19" stroke="#2B3648"/>
    <rect x="88" y="279" width="180" height="10" rx="4" fill="#64748B"/>
    <rect x="72" y="324" width="242" height="44" rx="8" fill="#0B0F19" stroke="#2B3648"/>
    <rect x="88" y="341" width="120" height="10" rx="4" fill="#64748B"/>
    <rect x="334" y="324" width="242" height="44" rx="8" fill="#0B0F19" stroke="${status === 'fail' || status === 'before' ? '#EF4444' : '#2B3648'}" stroke-width="${status === 'fail' || status === 'before' ? '2' : '1'}"/>
    <rect x="350" y="341" width="110" height="10" rx="4" fill="${status === 'fail' || status === 'before' ? '#FCA5A5' : '#64748B'}"/>

    <rect x="72" y="394" width="504" height="62" rx="8" fill="${status === 'fail' || status === 'before' ? '#EF4444' : badgeColor}" fill-opacity="0.1" stroke="${status === 'fail' || status === 'before' ? '#EF4444' : badgeColor}" stroke-dasharray="${status === 'fail' || status === 'before' ? '6 4' : 'none'}" stroke-opacity="0.65"/>
    <text x="92" y="421" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="${badgeColor}">${highlightLabel ?? (status === 'pass' ? 'Element visible & interactive · 200 OK' : 'Layout mismatch / assertion failed at selector')}</text>
    <text x="92" y="440" font-family="JetBrains Mono, monospace" font-size="10.5" fill="#94A3B8">Playwright Chromium 133 · viewport 1440×900 · trace saved</text>

    <!-- Right Summary Card -->
    <rect x="628" y="148" width="288" height="340" rx="12" fill="#111827" stroke="#1F2937"/>
    <text x="652" y="184" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#E2E8F0">DOM Telemetry</text>
    <line x1="652" y1="200" x2="892" y2="200" stroke="#1F2937"/>
    <text x="652" y="232" font-family="Inter, sans-serif" font-size="11.5" fill="#64748B">HTTP Status</text>
    <text x="892" y="232" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="12" fill="${status === 'fail' ? '#EF4444' : '#10B981'}">${status === 'fail' ? '500 / ERR' : '200 OK'}</text>
    <text x="652" y="264" font-family="Inter, sans-serif" font-size="11.5" fill="#64748B">LCP Timing</text>
    <text x="892" y="264" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="12" fill="#CBD5E1">${status === 'fail' ? '3.82s' : '1.14s'}</text>
    <text x="652" y="296" font-family="Inter, sans-serif" font-size="11.5" fill="#64748B">Console Errors</text>
    <text x="892" y="296" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="12" fill="${status === 'fail' || status === 'before' ? '#EF4444' : '#10B981'}">${status === 'fail' || status === 'before' ? '2 uncaught' : '0'}</text>
    <text x="652" y="328" font-family="Inter, sans-serif" font-size="11.5" fill="#64748B">A11y Score</text>
    <text x="892" y="328" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="12" fill="#CBD5E1">${status === 'fail' ? '74 / 100' : '96 / 100'}</text>

    <rect x="652" y="362" width="240" height="96" rx="8" fill="#0B0F19" stroke="#1F2937"/>
    <text x="668" y="388" font-family="JetBrains Mono, monospace" font-size="10.5" fill="#3B82F6">locator('[data-testid="submit"]')</text>
    <text x="668" y="408" font-family="JetBrains Mono, monospace" font-size="10.5" fill="#94A3B8">expect(response).toBeOK()</text>
    <text x="668" y="428" font-family="JetBrains Mono, monospace" font-size="10.5" fill="${badgeColor}">→ ${status === 'pass' || status === 'after' ? 'VERIFIED' : 'DIFF DETECTED'}</text>
  </svg>`;

  return encodeSvg(svg);
}
