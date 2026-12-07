<?php

namespace App\Support;

/**
 * Default cover banner: one design that shows the user's own name and @handle.
 * The user can only change its colour theme. Rendered as SVG on the fly (see MediaController),
 * so there are no image files to host. A chosen theme is stored in users.cover_path as "preset:<id>".
 */
class CoverPresets
{
    public const PREFIX = 'preset:';
    public const DEFAULT = 'sky';

    /** @var array<string, array<string, string>> */
    private const THEMES = [
        'sky' => ['label' => 'Sky', 'bg' => '#f8ede0', 'blob' => '#b2d1de', 'dot' => '#ffffff', 'dotOpacity' => '0.95', 'text' => '#111827', 'sub' => '#1f2937', 'pill' => '#ffffff', 'pillText' => '#111827'],
        'blush' => ['label' => 'Blush', 'bg' => '#fdeff0', 'blob' => '#f5b5c2', 'dot' => '#ffffff', 'dotOpacity' => '0.95', 'text' => '#3b0a1e', 'sub' => '#5b1735', 'pill' => '#ffffff', 'pillText' => '#3b0a1e'],
        'mint' => ['label' => 'Mint', 'bg' => '#eaf6ee', 'blob' => '#a9dbc0', 'dot' => '#ffffff', 'dotOpacity' => '0.95', 'text' => '#052e1c', 'sub' => '#14532d', 'pill' => '#ffffff', 'pillText' => '#052e1c'],
        'lavender' => ['label' => 'Lavender', 'bg' => '#f1ecfb', 'blob' => '#c3b2ee', 'dot' => '#ffffff', 'dotOpacity' => '0.95', 'text' => '#2d0440', 'sub' => '#4c1d95', 'pill' => '#ffffff', 'pillText' => '#2d0440'],
        'peach' => ['label' => 'Peach', 'bg' => '#fff1e2', 'blob' => '#f7c59b', 'dot' => '#ffffff', 'dotOpacity' => '0.95', 'text' => '#3a1a05', 'sub' => '#5c2e0c', 'pill' => '#ffffff', 'pillText' => '#3a1a05'],
        'midnight' => ['label' => 'Midnight', 'bg' => '#1b1535', 'blob' => '#3f3190', 'dot' => '#ffffff', 'dotOpacity' => '0.16', 'text' => '#ffffff', 'sub' => '#d6d3f0', 'pill' => '#ffffff', 'pillText' => '#1b1535'],
    ];

    /** @return list<string> */
    public static function ids(): array
    {
        return array_keys(self::THEMES);
    }

    public static function exists(?string $id): bool
    {
        return $id !== null && isset(self::THEMES[$id]);
    }

    public static function storedValue(string $id): string
    {
        return self::PREFIX.$id;
    }

    public static function isStored(?string $stored): bool
    {
        return str_starts_with(trim((string) $stored), self::PREFIX);
    }

    /** Theme id inside a stored value; unknown / old ids fall back to the default theme. */
    public static function idFromStored(?string $stored): string
    {
        $id = substr(trim((string) $stored), strlen(self::PREFIX));

        return self::exists($id) ? $id : self::DEFAULT;
    }

    /** URL of the banner; with a user id the banner carries that user's name and handle. */
    public static function url(string $id, ?int $userId = null, ?string $name = null): string
    {
        // url() follows the current request (incl. /index.php when the host doesn't rewrite /api), unlike APP_URL.
        $base = url('/api/v1/media/covers/'.$id);
        if ($userId) {
            $base .= '/'.$userId.'?v='.substr(md5((string) $name), 0, 8);
        }

        return $base;
    }

    /** @return list<array{id: string, label: string}> */
    public static function all(): array
    {
        $out = [];
        foreach (self::THEMES as $id => $t) {
            $out[] = ['id' => $id, 'label' => $t['label']];
        }

        return $out;
    }

    private static function esc(string $s): string
    {
        return htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }

    public static function svg(string $id, ?string $name = null, ?string $handle = null): ?string
    {
        $t = self::THEMES[$id] ?? null;
        if (! $t) {
            return null;
        }

        $name = trim((string) $name) !== '' ? trim((string) $name) : 'Your Name Here';
        if (mb_strlen($name) > 28) {
            $name = mb_substr($name, 0, 27).'…';
        }
        $handle = ltrim(trim((string) $handle), '@');
        $size = (int) max(36, min(72, round(72 * 14 / max(mb_strlen($name), 14))));

        $pill = '';
        if ($handle !== '') {
            $label = '@'.(mb_strlen($handle) > 24 ? mb_substr($handle, 0, 23).'…' : $handle);
            $w = (int) max(150, 56 + mb_strlen($label) * 16);
            $x = (int) round(960 - $w / 2);
            $pill = '<rect x="'.$x.'" y="276" width="'.$w.'" height="56" rx="28" fill="'.$t['pill'].'"/>'
                .'<text x="960" y="312" text-anchor="middle" font-size="26" font-weight="600" fill="'.$t['pillText'].'">'.self::esc($label).'</text>';
        }

        $nameEsc = self::esc($name);
        $font = "'DM Sans','Inter','Segoe UI',Arial,sans-serif";

        return <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 400" preserveAspectRatio="xMidYMid slice" width="1500" height="400" font-family="{$font}">
  <defs>
    <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="4" r="2.3" fill="{$t['dot']}" fill-opacity="{$t['dotOpacity']}"/>
    </pattern>
  </defs>
  <rect width="1500" height="400" fill="{$t['bg']}"/>
  <rect x="0" y="0" width="560" height="270" fill="url(#dots)"/>
  <circle cx="14" cy="8" r="112" fill="{$t['blob']}"/>
  <g fill="{$t['blob']}" stroke="{$t['blob']}" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="395" cy="150" r="42" stroke="none"/>
    <circle cx="345" cy="305" r="112" stroke="none"/>
    <circle cx="545" cy="262" r="40" stroke="none"/>
    <path d="M395 150 L350 250" stroke-width="40" fill="none"/>
    <path d="M395 300 L545 262" stroke-width="44" fill="none"/>
  </g>
  <ellipse cx="960" cy="390" rx="340" ry="380" fill="{$t['blob']}"/>
  <path d="M1230 250 C 1300 215, 1340 200, 1400 205" stroke="{$t['blob']}" stroke-width="80" stroke-linecap="round" fill="none"/>
  <circle cx="1480" cy="190" r="125" fill="{$t['blob']}"/>
  <text x="960" y="185" text-anchor="middle" font-size="{$size}" font-weight="700" fill="{$t['text']}">{$nameEsc}</text>
  <text x="960" y="232" text-anchor="middle" font-size="30" font-weight="600" fill="{$t['sub']}">Creator</text>
  {$pill}
</svg>
SVG;
    }
}
