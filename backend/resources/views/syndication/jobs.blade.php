<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>JobOrio XML feed · {{ $total }} jobs</title>
    <style>
        :root {
            color-scheme: light;
            --bg: #0f172a;
            --panel: #1e293b;
            --line: #334155;
            --text: #e2e8f0;
            --muted: #94a3b8;
            --accent: #34d399;
            --warn: #fbbf24;
        }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
            background: linear-gradient(160deg, #0b1220 0%, #111827 50%, #0f172a 100%);
            color: var(--text);
            min-height: 100vh;
        }
        .wrap { max-width: 1200px; margin: 0 auto; padding: 24px 16px 48px; }
        h1 { margin: 0 0 6px; font-size: 1.6rem; }
        .sub { color: var(--muted); margin: 0 0 18px; font-size: 0.95rem; }
        .bar {
            display: flex; flex-wrap: wrap; gap: 10px; align-items: center;
            margin-bottom: 18px;
        }
        .pill {
            display: inline-flex; align-items: center; gap: 6px;
            padding: 6px 10px; border-radius: 999px;
            background: rgba(52, 211, 153, 0.12); color: var(--accent);
            font-size: 0.8rem; font-weight: 600;
        }
        a.btn, button.btn {
            appearance: none; border: 1px solid var(--line); background: var(--panel);
            color: var(--text); text-decoration: none; border-radius: 8px;
            padding: 8px 12px; font-size: 0.85rem; cursor: pointer;
        }
        a.btn:hover, button.btn:hover { border-color: var(--accent); }
        form.search {
            display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px;
        }
        form.search input, form.search select {
            background: var(--panel); border: 1px solid var(--line); color: var(--text);
            border-radius: 8px; padding: 8px 10px; min-width: 180px;
        }
        .meta {
            background: var(--panel); border: 1px solid var(--line); border-radius: 12px;
            padding: 12px 14px; margin-bottom: 16px; font-size: 0.85rem; color: var(--muted);
            white-space: pre-wrap; word-break: break-word;
        }
        table {
            width: 100%; border-collapse: collapse; background: rgba(30, 41, 59, 0.7);
            border: 1px solid var(--line); border-radius: 12px; overflow: hidden;
        }
        th, td {
            text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line);
            vertical-align: top; font-size: 0.86rem;
        }
        th { background: rgba(15, 23, 42, 0.8); color: var(--muted); font-weight: 600; position: sticky; top: 0; }
        tr:last-child td { border-bottom: 0; }
        .title { font-weight: 600; color: #f8fafc; }
        .muted { color: var(--muted); }
        .sample { color: var(--warn); font-size: 0.75rem; font-weight: 700; }
        .empty { padding: 28px; text-align: center; color: var(--muted); }
        a { color: #67e8f9; }
    </style>
</head>
<body>
<div class="wrap">
    <h1>XML feed jobs</h1>
    <p class="sub">Full merged syndication cache from configured XML feeds. Use this page to verify what the API returns.</p>

    <div class="bar">
        <span class="pill">{{ number_format($total) }} shown</span>
        <span class="pill">{{ number_format($totalInFeed) }} in feed</span>
        <a class="btn" href="{{ $jsonUrl }}" target="_blank" rel="noreferrer">Public JSON API</a>
        <a class="btn" href="{{ $jsonUrl }}?all=1" target="_blank" rel="noreferrer">JSON (all=1)</a>
        <form method="post" action="{{ $refreshUrl }}" style="display:inline" onsubmit="return confirm('Refresh feed cache now?');">
            @csrf
            <button class="btn" type="submit" formaction="{{ $refreshUrl }}" formmethod="post" onclick="event.preventDefault(); fetch('{{ $refreshUrl }}', {method:'POST', headers:{'Accept':'application/json'}}).then(()=>location.reload());">
                Refresh cache
            </button>
        </form>
    </div>

    <form class="search" method="get" action="">
        <input type="search" name="search" value="{{ $search }}" placeholder="Search title, company, location…">
        <input type="text" name="feed" value="{{ $feed }}" placeholder="Feed slug (optional)">
        <button class="btn" type="submit">Filter</button>
        @if($search !== '' || $feed !== '')
            <a class="btn" href="{{ url()->current() }}">Clear</a>
        @endif
    </form>

    <div class="meta">{{ json_encode($source, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) }}</div>

    @if(count($jobs) === 0)
        <div class="empty">No jobs in the feed right now. Check source meta above for fetch errors (HTTP_429, CLOUDFLARE_BLOCKED, etc.).</div>
    @else
        <table>
            <thead>
            <tr>
                <th>#</th>
                <th>Title</th>
                <th>Company</th>
                <th>Location</th>
                <th>Category</th>
                <th>Feed</th>
                <th>Reference</th>
            </tr>
            </thead>
            <tbody>
            @foreach($jobs as $i => $job)
                <tr>
                    <td class="muted">{{ $i + 1 }}</td>
                    <td>
                        <div class="title">
                            @if(!empty($job['url']))
                                <a href="{{ $job['url'] }}" target="_blank" rel="noreferrer">{{ $job['title'] ?? '—' }}</a>
                            @else
                                {{ $job['title'] ?? '—' }}
                            @endif
                        </div>
                        @if(!empty($job['is_sample']))
                            <div class="sample">SAMPLE FALLBACK</div>
                        @endif
                    </td>
                    <td>{{ $job['company'] ?? '—' }}</td>
                    <td>{{ $job['location_label'] ?? ($job['location'] ?? '—') }}</td>
                    <td>{{ $job['category'] ?? '—' }}</td>
                    <td class="muted">{{ $job['syndication_feed_name'] ?? ($job['syndication_feed_slug'] ?? '—') }}</td>
                    <td class="muted"><code>{{ $job['reference_id'] ?? '—' }}</code></td>
                </tr>
            @endforeach
            </tbody>
        </table>
    @endif
</div>
</body>
</html>
