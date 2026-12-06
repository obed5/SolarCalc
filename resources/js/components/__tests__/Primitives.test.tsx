import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { InputField, Modal } from '../ui/Primitives';
import { Preloader } from '../ui/Preloader';
import IssuePanel from '../domain/IssuePanel';
import type { CalculationRun } from '@/types';

describe('Atelier Heliotechnique UI Primitives & IssuePanel', () => {
    it('binds InputField label to input via htmlFor and exposes aria-invalid on error', () => {
        render(
            <InputField
                label="Tension nominale"
                required
                error="Valeur hors plage"
                defaultValue="48"
            />
        );

        const input = screen.getByLabelText(/Tension nominale/i);
        expect(input).toBeTruthy();
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(screen.getByRole('alert').textContent).toContain('Valeur hors plage');
    });

    it('renders Modal with dialog semantics and closes on Escape key', () => {
        const onClose = vi.fn();
        render(
            <Modal open onClose={onClose} title="Paramètres PV">
                <p>Contenu technique</p>
            </Modal>
        );

        const dialog = screen.getByRole('dialog');
        expect(dialog.getAttribute('aria-modal')).toBe('true');
        expect(screen.getByText('Paramètres PV')).toBeTruthy();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('toggles documented scientific formulas and limits inside IssuePanel', () => {
        const mockRun: CalculationRun = {
            id: 1,
            module_type: 'pv_sizing',
            version_number: 2,
            is_current: true,
            engine_version: '2.0.0',
            status: 'valid_with_warnings',
            inputs_json: {},
            units_json: {},
            outputs_json: {},
            assumptions_json: [{ code: 'HSP', message: 'Irradiation HSP = 5,2 kWh/m²/j', severity: 'assumption' }],
            missing_data_json: [],
            formulas_json: [
                {
                    code: 'PV_VOC_COLD',
                    name: 'Voc corrigée à froid',
                    expression: 'Voc_cold = Voc_STC * (1 + beta_Voc * (T_min - 25))',
                    variables: 'Voc_STC (V), beta_Voc (%/°C), T_min (°C)',
                    limits: 'Modèle linéaire IEC 62548',
                },
            ],
            warnings_json: [
                { code: 'PV_MARGE', message: 'Marge tension Voc proche de la limite.', severity: 'warning' },
            ],
            errors_json: [],
            summary_metrics_json: {},
            created_at: '2026-12-06T10:00:00Z',
        };

        render(<IssuePanel run={mockRun} />);

        expect(screen.getByText(/PV_MARGE/)).toBeTruthy();
        const toggleBtn = screen.getByRole('button', { name: /Formules documentées/i });
        fireEvent.click(toggleBtn);
        expect(screen.getByText(/Voc corrigée à froid/)).toBeTruthy();
        expect(screen.getByText(/Modèle linéaire IEC 62548/)).toBeTruthy();
    });

    it('renders accessible Preloader with status role and heliotechnical label', () => {
        render(<Preloader variant="inline" label="Calcul horaire 8 760 h…" sublabel="MOTEUR PV & IEC" />);

        const status = screen.getByRole('status');
        expect(status).toBeTruthy();
        expect(status.textContent).toContain('Calcul horaire 8 760 h…');
        expect(status.textContent).toContain('MOTEUR PV & IEC');
    });
});
