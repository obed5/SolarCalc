<?php

declare(strict_types=1);

namespace App\Domains\Standards\Controllers;

use App\Engine\Standards\StandardsLibrary;
use App\Http\Controllers\Controller;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Carbon;
use Inertia\Inertia;
use Inertia\Response;

/** Livre des normes : consultation et version PDF. */
class StandardsController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Standards/Index', [
            'standards' => StandardsLibrary::book(),
            'calculations' => StandardsLibrary::byCalculation(),
            'domains' => StandardsLibrary::DOMAINS,
            'checkedOn' => StandardsLibrary::CHECKED_ON,
        ]);
    }

    public function pdf(Request $request): HttpResponse
    {
        $options = new Options;
        $options->set('isRemoteEnabled', false);
        $dompdf = new Dompdf($options);
        $dompdf->loadHtml(view('pdf.standards', [
            'appName' => config('app.name'),
            'byDomain' => collect(StandardsLibrary::book())->groupBy('domain_label'),
            'calculations' => StandardsLibrary::byCalculation(),
            'checkedOn' => Carbon::parse(StandardsLibrary::CHECKED_ON)->format('d/m/Y'),
        ])->render());
        $dompdf->setPaper('A4', 'portrait');
        $dompdf->render();
        $disposition = $request->query('mode') === 'download' ? 'attachment' : 'inline';

        return response((string) $dompdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => $disposition.'; filename="livre-des-normes.pdf"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
