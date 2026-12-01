import { describe, expect, it } from 'vitest';
import {
    addNodeToDocument,
    alignSelectedNodes,
    buildNetlistAndValidate,
    cableRunLengthMeters,
    computeCalibratedPixelsPerMeter,
    connectNodePorts,
    createEmptyDocument,
    deleteNodeAndWires,
    extractBom,
    getPortWorldPosition,
    roomAreaSqMeters,
    rotateNode90,
    snapToGrid,
    wallLengthMeters,
} from '../core/engine';
import { exportDocumentToDxf } from '../exporters/dxfExporter';
import { exportDocumentToSvg } from '../exporters/svgExporter';
import { parseDxfToImportedVectors } from '../importers/dxfImporter';
import { getSymbolDefinition } from '../symbols/iecLibrary';

describe('electrical-editor pure core', () => {
    it('snaps coordinates and auto-increments IEC designations', () => {
        expect(snapToGrid(37, 20, true)).toBe(40);
        expect(snapToGrid(37, 20, false)).toBe(37);

        let doc = createEmptyDocument('pv_schematic', 'Centrale PV');
        const r1 = addNodeToDocument(doc, 'pv_array', 42, 61, true);
        doc = r1.doc;
        const r2 = addNodeToDocument(doc, 'pv_array', 142, 61, true);
        doc = r2.doc;

        expect(r1.node.designation).toBe('PV1');
        expect(r2.node.designation).toBe('PV2');
        expect(r1.node.x).toBe(40);
        expect(r1.node.y).toBe(60);
    });

    it('rotates port coordinates accurately and aligns multiple nodes', () => {
        let doc = createEmptyDocument('single_line', 'Unifilaire');
        const r1 = addNodeToDocument(doc, 'breaker', 100, 100, true);
        doc = r1.doc;
        const r2 = addNodeToDocument(doc, 'breaker', 260, 180, true);
        doc = r2.doc;

        const def = getSymbolDefinition('breaker')!;
        const inPort = def.ports[0];
        const before = getPortWorldPosition(r1.node, inPort);
        expect(before).toEqual({ x: 100, y: 120 });

        doc = rotateNode90(doc, r1.node.id);
        const rotatedNode = doc.nodes.find((n) => n.id === r1.node.id)!;
        const after = getPortWorldPosition(rotatedNode, inPort);
        expect(after).toEqual({ x: 130, y: 90 });

        doc = alignSelectedNodes(doc, [r1.node.id, r2.node.id], 'left');
        expect(doc.nodes[0].x).toBe(100);
        expect(doc.nodes[1].x).toBe(100);
    });

    it('builds electrical netlist, detects DC/AC domain mismatch and extracts BOM', () => {
        let doc = createEmptyDocument('pv_schematic', 'Test Netlist');
        const pv = addNodeToDocument(doc, 'pv_array', 80, 100, true);
        doc = pv.doc;
        const inv = addNodeToDocument(doc, 'inverter', 280, 100, true);
        doc = inv.doc;

        // Valid DC -> DC link
        doc = connectNodePorts(doc, pv.node.id, 'dc_plus', inv.node.id, 'pv_in');
        let netlist = buildNetlistAndValidate(doc);
        expect(netlist.connections).toHaveLength(1);
        expect(netlist.warnings).toHaveLength(0);

        // Invalid DC -> AC_3P link must raise ELECTRICAL_DOMAIN_MISMATCH
        doc = connectNodePorts(doc, pv.node.id, 'dc_minus', inv.node.id, 'ac_out');
        netlist = buildNetlistAndValidate(doc);
        expect(netlist.warnings.some((w) => w.code === 'ELECTRICAL_DOMAIN_MISMATCH')).toBe(true);

        const bom = extractBom(doc);
        expect(bom).toHaveLength(2);

        // Deleting a node removes its attached wires cleanly
        doc = deleteNodeAndWires(doc, pv.node.id);
        expect(doc.nodes).toHaveLength(1);
        expect(doc.wires).toHaveLength(0);
    });

    it('computes architectural wall lengths, room areas and exports valid SVG and DXF AC1009', () => {
        let doc = createEmptyDocument('architectural_plan', 'Plan RDC');
        doc.architecture.walls.push({
            id: 'w1',
            x1: 0,
            y1: 0,
            x2: 200, // 200px / 40px/m = 5m
            y2: 0,
            thicknessMm: 200,
            layerId: 'layer-arch',
        });
        doc.architecture.rooms.push({
            id: 'rm1',
            name: 'Salle Serveur',
            x: 0,
            y: 0,
            width: 200, // 5m
            height: 160, // 4m -> 20 m²
            layerId: 'layer-arch',
        });
        const sock = addNodeToDocument(doc, 'archi_socket', 40, 40, true);
        doc = sock.doc;

        expect(wallLengthMeters(doc.architecture.walls[0])).toBe(5);
        expect(roomAreaSqMeters(200, 160)).toBe(20);

        const svg = exportDocumentToSvg(doc);
        expect(svg).toContain('<svg ');
        expect(svg).toContain('Salle Serveur (20 m²)');
        expect(svg).toContain('PC1');

        const dxf = exportDocumentToDxf(doc);
        expect(dxf).toContain('AC1009');
        expect(dxf).toContain('LAYER-ARCH');
        expect(dxf).toContain('ENTITIES');
        expect(dxf).toContain('EOF');
    });

    it('calibrates 2-point real-world scale and round-trips ASCII DXF import', () => {
        // Suppose 150 cm (1.5 m) measures 90 px on an imported architect plan -> 60 px/m
        const ppm = computeCalibratedPixelsPerMeter({ x: 100, y: 200 }, { x: 190, y: 200 }, 1.5);
        expect(ppm).toBe(60);

        const sampleDxf = [
            '0', 'SECTION',
            '2', 'ENTITIES',
            '0', 'LINE', '8', 'WALLS', '10', '0', '20', '0', '11', '10', '21', '0',
            '0', 'LWPOLYLINE', '8', 'ROOM', '70', '1',
            '10', '0', '20', '0',
            '10', '10', '20', '0',
            '10', '10', '20', '8',
            '10', '0', '20', '8',
            '0', 'TEXT', '8', 'LABELS', '10', '4', '20', '4', '40', '0.5', '1', 'SEJOUR',
            '0', 'ENDSEC',
            '0', 'EOF',
        ].join('\n');

        const imported = parseDxfToImportedVectors(sampleDxf, 'appartements_kolwezi.dxf');
        expect(imported.vectors.lines.length).toBe(5); // 1 LINE + 4 closed LWPOLYLINE edges
        expect(imported.vectors.texts[0].text).toBe('SEJOUR');
        expect(imported.entityCount).toBe(6);
    });

    it('calculates calibrated multi-segment cable run lengths, totals and SVG/DXF export', () => {
        const doc = createEmptyDocument('architectural_plan', 'Plan Appartement');
        doc.architecture.pixelsPerMeter = 50; // 50px = 1m
        doc.cableRuns.push({
            id: 'cr1',
            label: 'Prises Séjour',
            cableSpec: '3G2.5 mm² Cu XLPE',
            domain: 'AC_1P',
            layerId: 'layer-elec',
            points: [
                { x: 0, y: 0 },
                { x: 250, y: 0 },   // 5m
                { x: 250, y: 150 }, // 3m -> total 8m
            ],
        });

        expect(cableRunLengthMeters(doc.cableRuns[0], 50)).toBe(8);
        const netlist = buildNetlistAndValidate(doc);
        expect(netlist.cableTotals).toHaveLength(1);
        expect(netlist.cableTotals[0].totalMeters).toBe(8);

        const svg = exportDocumentToSvg(doc);
        expect(svg).toContain('Prises Séjour (8 m)');

        const dxf = exportDocumentToDxf(doc);
        expect(dxf).toContain('Prises Séjour');
    });
});
