<!DOCTYPE html>
@php
    // Thème par défaut selon le rôle (Planche pour l'ingénierie, Papier sinon) ; le choix de l'utilisateur (localStorage) prime.
    $scDefaultTheme = 'light';
    try {
        if (auth()->check() && auth()->user()->hasAnyRole(['super_admin', 'admin', 'engineer'])) {
            $scDefaultTheme = 'dark';
        }
    } catch (\Throwable $e) {
        $scDefaultTheme = 'light';
    }
@endphp
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="h-full bg-bg antialiased" data-default-theme="{{ $scDefaultTheme }}">
<head>
    <script>
        (function () {
            var root = document.documentElement;
            var theme = null;
            try { theme = window.localStorage.getItem('sc-theme'); } catch (e) {}
            if (theme !== 'dark' && theme !== 'light') theme = root.getAttribute('data-default-theme');
            if (theme === 'dark') root.setAttribute('data-theme', 'dark');
        })();
    </script>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title inertia>{{ config('app.name', 'Jawen Services') }}</title>
    <style>
        #solarcalc-boot-preloader {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
            background-color: #F7F4EC;
            background-image:
                linear-gradient(to right, rgba(19, 32, 46, 0.05) 1px, transparent 1px),
                linear-gradient(to bottom, rgba(19, 32, 46, 0.05) 1px, transparent 1px);
            background-size: 20px 20px;
            transition: opacity 240ms ease, visibility 240ms ease;
        }
        #solarcalc-boot-preloader.is-hidden {
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
        }
        #solarcalc-boot-preloader .sc-card {
            width: 100%;
            max-width: 280px;
            background: #FFFFFF;
            border: 1px solid #D8D1BF;
            border-top: 1.5px solid #13202E;
            border-radius: 0;
            padding: 24px 20px;
            text-align: center;
            box-shadow: none;
            font-family: system-ui, -apple-system, sans-serif;
            color: #13202E;
        }
        #solarcalc-boot-preloader .sc-title {
            margin-top: 14px;
            font-size: 16px;
            font-weight: 700;
            letter-spacing: -0.01em;
            color: #13202E;
        }
        #solarcalc-boot-preloader .sc-sub {
            margin-top: 4px;
            font-family: ui-monospace, Consolas, monospace;
            font-size: 10px;
            letter-spacing: 0.1em;
            text-transform: uppercase;
            color: #0B2E59;
        }
        #solarcalc-boot-preloader .sc-bar {
            margin-top: 16px;
            height: 3px;
            width: 100%;
            overflow: hidden;
            border-radius: 9999px;
            background: #EFEADC;
        }
        #solarcalc-boot-preloader .sc-bar-fill {
            height: 100%;
            width: 40%;
            border-radius: 9999px;
            background: #C77700;
            animation: sc-boot-sweep 1.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        #solarcalc-boot-preloader .sc-orbit {
            transform-origin: 32px 32px;
            animation: sc-boot-spin 1.35s cubic-bezier(0.55, 0.15, 0.45, 0.85) infinite;
        }
        @keyframes sc-boot-spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
        }
        @keyframes sc-boot-sweep {
            0% { transform: translateX(-110%); }
            100% { transform: translateX(260%); }
        }
        [data-theme='dark'] #solarcalc-boot-preloader {
            background-color: #0A1F3D;
            background-image:
                linear-gradient(to right, rgba(234, 242, 255, 0.07) 1px, transparent 1px),
                linear-gradient(to bottom, rgba(234, 242, 255, 0.07) 1px, transparent 1px);
        }
        [data-theme='dark'] #solarcalc-boot-preloader .sc-card {
            background: #0E2747;
            border-color: #1E4472;
            border-top-color: #EAF2FF;
            color: #EAF2FF;
        }
        [data-theme='dark'] #solarcalc-boot-preloader .sc-title { color: #EAF2FF; }
        [data-theme='dark'] #solarcalc-boot-preloader .sc-sub { color: #9EC1EE; }
        [data-theme='dark'] #solarcalc-boot-preloader .sc-bar { background: #133158; }
        [data-theme='dark'] #solarcalc-boot-preloader .sc-bar-fill { background: #FFB020; }
        #solarcalc-boot-preloader .sc-title { font-family: 'Chivo', system-ui, sans-serif; font-weight: 800; }
        @media (prefers-reduced-motion: reduce) {
            #solarcalc-boot-preloader .sc-orbit,
            #solarcalc-boot-preloader .sc-bar-fill {
                animation: none;
            }
        }
    </style>
    <noscript><style>#solarcalc-boot-preloader { display: none !important; }</style></noscript>
    @routes
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.tsx'])
    @inertiaHead
</head>
<body class="h-full font-body text-text selection:bg-accent-soft selection:text-text">
    <div id="solarcalc-boot-preloader" role="status" aria-live="polite" aria-label="Chargement de {{ config('app.name') }}">
        <div class="sc-card">
            <svg width="58" height="58" viewBox="0 0 64 64" fill="none" aria-hidden="true" style="margin:0 auto;display:block;">
                <circle cx="32" cy="32" r="28" stroke="#8C8471" stroke-width="1.25" stroke-dasharray="3 3" />
                <circle cx="32" cy="32" r="22" stroke="#0B2E59" stroke-width="1.5" stroke-opacity="0.22" />
                <g class="sc-orbit">
                    <circle cx="32" cy="32" r="22" stroke="#C77700" stroke-width="2.75" stroke-linecap="round" stroke-dasharray="36 105" />
                    <circle cx="32" cy="10" r="3" fill="#C77700" />
                </g>
                <rect x="23" y="23" width="18" height="18" rx="2" fill="#E3ECF8" stroke="#0B2E59" stroke-width="1.6" />
                <line x1="32" y1="23" x2="32" y2="41" stroke="#0B2E59" stroke-width="1.1" />
                <line x1="23" y1="32" x2="41" y2="32" stroke="#0B2E59" stroke-width="1.1" />
                <line x1="32" y1="2" x2="32" y2="6" stroke="#0B2E59" stroke-width="1.4" />
                <line x1="32" y1="58" x2="32" y2="62" stroke="#0B2E59" stroke-width="1.4" />
                <line x1="2" y1="32" x2="6" y2="32" stroke="#0B2E59" stroke-width="1.4" />
                <line x1="58" y1="32" x2="62" y2="32" stroke="#0B2E59" stroke-width="1.4" />
            </svg>
            <div class="sc-title">{{ config('app.name', 'Jawen Services') }}</div>
            <div class="sc-sub">Ingénierie PV &amp; Électrotechnique</div>
            <div class="sc-bar"><div class="sc-bar-fill"></div></div>
        </div>
    </div>
    @inertia
</body>
</html>
