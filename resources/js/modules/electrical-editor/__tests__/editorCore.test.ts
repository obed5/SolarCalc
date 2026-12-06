import { describe, expect, it } from 'vitest';
import {
    addNodeToDocument,
    alignSelectedNodes,
    buildNetlistAndValidate,
    cableRunLengthMeters,
    computeCalibratedPixelsPerMeter,
    connectNodePorts,
    createEmptyDocument,
    duplicateNodeInDocument,
    extractBom,
    rotateNode90,
} from '../core/engine';
import { exportDocumentToDxf } from '../exporters/dxfExporter';
import { exportDocumentToSvg } from '../exporters/svgExporter';
import { parseDxfToImportedVectors } from '../importers/dxfImporter';
import { IEC_SYMBOL_LIBRARY } from '../symbols/iecLibrary';

describe('ElectricalEditor core engine v2', () => {
    it('places IEC symbols, auto-increments designations, duplicates, aligns and rotates', () => {
        let doc = createEmptyDocument('single_line', 'Schéma test');
        const n1 = addNodeToDocument(doc, 'pv_array', 100, 120);
        doc = n1.doc;
        const n2 = addNodeToDocument(doc, 'pv_array', 240, 180);
        doc = n2.doc;

        expect(n1.node.designation).toBe('PV1');
        expect(n2.node.designation).toBe('PV2');
        expect(IEC_SYMBOL_LIBRARY.length).toBeGreaterThanOrEqual(30);

        const dup = duplicateNodeInDocument(doc, n1.node.id);
        expect(dup.node?.designation).toBe('PV3');
        doc = dup.doc;

        doc = alignSelectedNodes(doc, [n1.node.id, n2.node.id], 'top');
        expect(doc.nodes[0].y).toBe(120);
        expect(doc.nodes[1].y).toBe(120);

        doc = rotateNode90(doc, n1.node.id);
        expect(doc.nodes[0].rotation).toBe(90);

        const dxf = exportDocumentToDxf(doc);
        expect(dxf).toContain('AC1009');
        expect(dxf).toContain('PV1');
    });

    it('detects electrical domain mismatch, DC polarity inversion, self short-circuit and missing protections', () => {
        let doc = createEmptyDocument('pv_schematic', 'Validation complète');
        const pv = addNodeToDocument(doc, 'pv_array', 80, 100);
        doc = pv.doc;
        const bat = addNodeToDocument(doc, 'battery', 260, 100);
        doc = bat.doc;
        const inv = addNodeToDocument(doc, 'inverter', 440, 100);
        doc = inv.doc;
        const brk = addNodeToDocument(doc, 'breaker', 620, 100);
        doc = brk.doc;

        // 1. Domain mismatch: DC -> AC
        doc = connectNodePorts(doc, pv.node.id, 'dc_plus', brk.node.id, 'in');
        // 2. DC polarity inversion: PV+ -> BAT-
        doc = connectNodePorts(doc, pv.node.id, 'dc_plus', bat.node.id, 'dc_neg');
        // 3. Direct PV -> Inverter without DC protection
        doc = connectNodePorts(doc, pv.node.id, 'dc_plus', inv.node.id, 'pv_in');
        // 4. Self short-circuit: PV+ -> PV-
        doc = connectNodePorts(doc, pv.node.id, 'dc_plus', pv.node.id, 'dc_minus');

        const report = buildNetlistAndValidate(doc, {
            installedPvKwp: 12.0, // PV1 defaults to 5.5 kWc -> triggers STUDY_PV_MISMATCH
            batteryBusVoltageV: 96, // BAT1 defaults to 48 V -> triggers STUDY_BATTERY_VOLTAGE_MISMATCH
        });

        const codes = report.warnings.map((w) => w.code);
        expect(codes).toContain('ELECTRICAL_DOMAIN_MISMATCH');
        expect(codes).toContain('DC_POLARITY_MISMATCH');
        expect(codes).toContain('MISSING_PV_PROTECTION');
        expect(codes).toContain('SELF_SHORT_CIRCUIT');
        expect(codes).toContain('MISSING_DC_SPD');
        expect(codes).toContain('STUDY_PV_MISMATCH');
        expect(codes).toContain('STUDY_BATTERY_VOLTAGE_MISMATCH');
    });

    it('detects duplicate designations and unconnected nodes', () => {
        let doc = createEmptyDocument('distribution', 'Distribution');
        const b1 = addNodeToDocument(doc, 'breaker', 100, 100);
        doc = b1.doc;
        const b2 = addNodeToDocument(doc, 'breaker', 260, 100);
        doc = b2.doc;
        // Force duplicate designation
        doc = {
            ...doc,
            nodes: doc.nodes.map((n, idx) => (idx === 1 ? { ...n, designation: 'Q1' } : n)),
        };

        const report = buildNetlistAndValidate(doc);
        const codes = report.warnings.map((w) => w.code);
        expect(codes).toContain('DUPLICATE_DESIGNATION');
        expect(codes).toContain('UNCONNECTED_NODE');
    });

    it('extracts grouped BOM and exports valid SVG with title block and disclaimer', () => {
        let doc = createEmptyDocument('single_line', 'Unifilaire TGBT');
        const q1 = addNodeToDocument(doc, 'breaker', 100, 100);
        doc = q1.doc;
        const q2 = addNodeToDocument(doc, 'breaker', 220, 100);
        doc = q2.doc;
        const m1 = addNodeToDocument(doc, 'motor_3p', 360, 100);
        doc = m1.doc;

        const bom = extractBom(doc);
        const breakerRow = bom.find((r) => r.symbolType === 'breaker');
        expect(breakerRow?.quantity).toBe(2);

        const svg = exportDocumentToSvg(doc);
        expect(svg).toContain('<svg');
        expect(svg).toContain('Unifilaire TGBT');
        expect(svg).toContain('conformité réglementaire');
    });

    it('calibrates floorplan scale and parses ASCII DXF vectors', () => {
        const ppm = computeCalibratedPixelsPerMeter({ x: 100, y: 200 }, { x: 400, y: 200 }, 5.0);
        expect(ppm).toBe(60);

        const sampleDxf = [
            '0', 'SECTION', '2', 'ENTITIES',
            '0', 'LINE', '8', 'MURS', '10', '0', '20', '0', '11', '10', '21', '0',
            '0', 'CIRCLE', '8', 'MOBILIER', '10', '5', '20', '3', '40', '1',
            '0', 'TEXT', '8', 'PIECES', '10', '2', '20', '2', '40', '0.5', '1', 'SEJOUR',
            '0', 'ENDSEC', '0', 'EOF',
        ].join('\n');

        const parsed = parseDxfToImportedVectors(sampleDxf, 'plan_rdc.dxf');
        expect(parsed.entityCount).toBe(3);
        expect(parsed.vectors.lines.length).toBe(1);
        expect(parsed.vectors.circles.length).toBe(1);
        expect(parsed.vectors.texts[0].text).toBe('SEJOUR');
    });

    it('computes multi-segment cable run lengths in calibrated meters and exports to SVG/DXF', () => {
        const doc = createEmptyDocument('architectural_plan', 'Implantation RDC');
        doc.architecture.pixelsPerMeter = 50;
        doc.cableRuns = [
            {
                id: 'crun_1',
                label: 'Circuit Prises Séjour',
                cableSpec: '3G2.5 mm² Cu XLPE',
                domain: 'AC_1P',
                layerId: 'layer-elec',
                points: [
                    { x: 100, y: 100 },
                    { x: 350, y: 100 }, // 250 px = 5 m
                    { x: 350, y: 250 }, // 150 px = 3 m => total 8 m
                ],
            },
        ];

        expect(cableRunLengthMeters(doc.cableRuns[0], 50)).toBe(8);
        const report = buildNetlistAndValidate(doc);
        expect(report.cableTotals).toHaveLength(1);
        expect(report.cableTotals[0].totalMeters).toBe(8);

        expect(exportDocumentToSvg(doc)).toContain('Circuit Prises Séjour (8.0 m)');
        expect(exportDocumentToDxf(doc)).toContain('Circuit Prises Séjour (8.0 m)');
    });
});
