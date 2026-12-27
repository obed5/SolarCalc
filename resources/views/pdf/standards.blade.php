<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Livre des normes</title>
<style>
  @page { size: A4 portrait; margin: 15mm; }
  body { font-family: DejaVu Sans, sans-serif; font-size: 9.5px; color: #13202E; line-height: 1.45; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  h2 { font-size: 13px; border-bottom: 1.5px solid #0B2E59; padding-bottom: 3px; margin: 16px 0 6px; }
  h3 { font-size: 10.5px; color: #0B2E59; margin: 0 0 1px; }
  .muted { color: #4C5A66; font-size: 8.5px; margin: 0 0 3px; }
  .norm { page-break-inside: avoid; margin-bottom: 9px; }
  .norm p { margin: 0 0 2px; }
  ul { margin: 2px 0 2px 14px; padding: 0; }
  .note { border: 1px solid #A84E14; background: #FBEFD6; padding: 6px 9px; margin: 8px 0; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #D8D1BF; padding: 3px 5px; text-align: left; font-size: 8.3px; vertical-align: top; }
  th { background: #EFEADC; }
  tr { page-break-inside: avoid; }
  a { color: #0B2E59; }
</style>
</head>
<body>
  <h1>Livre des normes</h1>
  <p class="muted">{{ $appName }} · Éditions contrôlées le {{ $checkedOn }}</p>
  <p class="note">Ce livre résume les normes avec nos propres mots. Il ne remplace pas les textes officiels, protégés par le droit d'auteur et vendus par leurs éditeurs. En cas de doute, le texte officiel et la réglementation locale font foi.</p>

  <h2>Norme de chaque calcul</h2>
  <table>
    <tr><th>Calcul</th><th>Norme</th><th>Sert à</th><th>Statut</th></tr>
    @foreach ($calculations as $calculation)
      @foreach ($calculation['standards'] as $s)
        <tr><td>{{ $loop->first ? $calculation['label'] : '' }}</td><td>{{ $s['code'] }}</td><td>{{ $s['use'] }}</td><td>{{ $s['role_label'] }}</td></tr>
      @endforeach
    @endforeach
  </table>

  @foreach ($byDomain as $domain => $standards)
    @foreach ($standards as $s)
      <div class="norm">
        @if ($loop->first)<h2>{{ $domain }}</h2>@endif
        <h3>{{ $s['code'] }} — {{ $s['title'] }}</h3>
        <p class="muted">{{ $s['publisher'] }} · Édition : {{ $s['edition'] }} · <a href="{{ $s['url'] }}">Source consultée</a></p>
        <p>{{ $s['summary'] }}</p>
        <ul>@foreach ($s['points'] as $point)<li>{{ $point }}</li>@endforeach</ul>
      </div>
    @endforeach
  @endforeach
</body>
</html>
