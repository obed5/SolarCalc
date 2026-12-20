import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    AlignHorizontalJustifyStart,
    AlignVerticalJustifyStart,
    AlertTriangle,
    Copy,
    Download,
    Eye,
    EyeOff,
    FileCode2,
    FileDown,
    Grid,
    Image as ImageIcon,
    Layers,
    Lock,
    MousePointer2,
    PanelLeft,
    PanelRight,
    Plus,
    Redo2,
    RotateCw,
    Ruler,
    Save,
    Square,
    Trash2,
    Type,
    Undo2,
    Unlock,
    Upload,
    Waypoints,
    ZoomIn,
    ZoomOut,
} from '@/components/ui/icons';
import axios from 'axios';
import {
    addNodeToDocument,
    alignSelectedNodes,
    buildNetlistAndValidate,
    cableRunLengthMeters,
    computeCalibratedPixelsPerMeter,
    computeOrthogonalPoints,
    connectNodePorts,
    deleteNodeAndWires,
    duplicateNodeInDocument,
    extractBom,
    getPortWorldPosition,
    roomAreaSqMeters,
    rotateNode90,
    snapToGrid,
    uid,
    wallLengthMeters,
} from '../core/engine';
import type { DiagramDocument, ElectricalDomain, SchematicNode, StudyCheckContext } from '../core/types';
import { exportDocumentToDxf } from '../exporters/dxfExporter';
import { exportDocumentToPng } from '../exporters/pngExporter';
import { exportDocumentToSvg } from '../exporters/svgExporter';
import { parseDxfToImportedVectors } from '../importers/dxfImporter';
import { getSymbolDefinition, IEC_SYMBOL_LIBRARY } from '../symbols/iecLibrary';

type EditorTool = 'select' | 'wire' | 'cable_run' | 'wall' | 'room' | 'door' | 'window' | 'annotation' | 'calibrate';

export interface SavePayload {
    document_json: DiagramDocument;
    netlist_json: ReturnType<typeof buildNetlistAndValidate>;
    bom_extract_json: ReturnType<typeof extractBom>;
    svg_snapshot: string;
    change_note: string;
}

interface ElectricalEditorProps {
    initialDocument: DiagramDocument;
    canEdit: boolean;
    saving?: boolean;
    pdfExportUrl: string;
    underlayUploadUrl: string;
    studyContext?: StudyCheckContext | null;
    onSave: (payload: SavePayload) => void;
}

const categoryLabels: Record<string, string> = {
    pv: 'Photovoltaïque DC',
    sources: 'Sources & Transfo/GE',
    distribution: 'Distribution & Protections',
    control: 'Commande & Moteurs',
    architectural: 'Implantation Archi',
};

export default function ElectricalEditor({
    initialDocument,
    canEdit,
    saving = false,
    pdfExportUrl,
    underlayUploadUrl,
    studyContext = null,
    onSave,
}: ElectricalEditorProps) {
    const [doc, setDoc] = useState<DiagramDocument>(initialDocument);
    const [past, setPast] = useState<DiagramDocument[]>([]);
    const [future, setFuture] = useState<DiagramDocument[]>([]);
    const [isDirty, setIsDirty] = useState(false);
    const [showLeftPanel, setShowLeftPanel] = useState(true);
    const [showRightPanel, setShowRightPanel] = useState(true);

    const [tool, setTool] = useState<EditorTool>('select');
    const [zoom, setZoom] = useState(1);
    const [snapEnabled, setSnapEnabled] = useState(true);
    const [showGrid, setShowGrid] = useState(true);
    const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
    const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
    const [selectedCableRunId, setSelectedCableRunId] = useState<string | null>(null);
    const [draftCablePoints, setDraftCablePoints] = useState<Array<{ x: number; y: number }>>([]);
    const [activeCategory, setActiveCategory] = useState<string>(
        initialDocument.mode === 'architectural_plan' ? 'architectural' : 'pv'
    );
    const [changeNote, setChangeNote] = useState('');
    const [importingPlan, setImportingPlan] = useState(false);
    const [importStatusMsg, setImportStatusMsg] = useState<string | null>(null);
    const [calibrateStart, setCalibrateStart] = useState<{ x: number; y: number } | null>(null);

    // Drag & wire drawing transient states
    const svgRef = useRef<SVGSVGElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [dragging, setDragging] = useState<{ nodeId: string; offsetX: number; offsetY: number } | null>(null);
    const [wireStart, setWireStart] = useState<{ nodeId: string; portId: string } | null>(null);
    const [wallStart, setWallStart] = useState<{ x: number; y: number } | null>(null);
    const [cursorPt, setCursorPt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const ppm = doc.architecture.pixelsPerMeter || 40;

    const commitDoc = (next: DiagramDocument) => {
        setPast((prev) => [...prev.slice(-29), doc]);
        setFuture([]);
        setIsDirty(true);
        setDoc(next);
    };

    const undo = () => {
        if (past.length === 0) return;
        const previous = past[past.length - 1];
        setPast((p) => p.slice(0, -1));
        setFuture((f) => [doc, ...f]);
        setDoc(previous);
    };

    const redo = () => {
        if (future.length === 0) return;
        const next = future[0];
        setFuture((f) => f.slice(1));
        setPast((p) => [...p, doc]);
        setDoc(next);
    };

    const netlist = useMemo(() => buildNetlistAndValidate(doc, studyContext), [doc, studyContext]);
    const bom = useMemo(() => extractBom(doc), [doc]);
    const nodeMap = useMemo(() => new Map(doc.nodes.map((n) => [n.id, n])), [doc.nodes]);
    const visibleLayers = useMemo(() => new Set(doc.layers.filter((l) => l.visible).map((l) => l.id)), [doc.layers]);
    const lockedLayers = useMemo(() => new Set(doc.layers.filter((l) => l.locked).map((l) => l.id)), [doc.layers]);

    const selectedNode: SchematicNode | undefined =
        selectedNodeIds.length === 1 ? nodeMap.get(selectedNodeIds[0]) : undefined;
    const selectedWire = selectedWireId ? doc.wires.find((w) => w.id === selectedWireId) : undefined;
    const selectedCableRun = selectedCableRunId ? (doc.cableRuns ?? []).find((c) => c.id === selectedCableRunId) : undefined;

    const finalizeCableRun = () => {
        if (draftCablePoints.length < 2) {
            setDraftCablePoints([]);
            return;
        }
        const label = window.prompt('Nom / Circuit de ce cheminement câble (ex. Circuit Prises Séjour) :', `Gaine ${(doc.cableRuns?.length ?? 0) + 1}`) ?? '';
        const spec = window.prompt('Section / Type de câble :', '3G2.5 mm² Cu XLPE') ?? '3G2.5 mm² Cu XLPE';
        const run = {
            id: uid('crun'),
            label,
            cableSpec: spec,
            domain: 'AC_1P' as ElectricalDomain,
            layerId: 'layer-elec',
            points: draftCablePoints,
        };
        commitDoc({
            ...doc,
            cableRuns: [...(doc.cableRuns ?? []), run],
        });
        setDraftCablePoints([]);
        setSelectedCableRunId(run.id);
        setTool('select');
    };

    const clientToSvgCoords = (clientX: number, clientY: number) => {
        const svg = svgRef.current;
        if (!svg) return { x: 0, y: 0 };
        const rect = svg.getBoundingClientRect();
        return {
            x: (clientX - rect.left) / zoom,
            y: (clientY - rect.top) / zoom,
        };
    };

    const handleCanvasDrop = (e: React.DragEvent<SVGSVGElement>) => {
        e.preventDefault();
        if (!canEdit) return;
        const symbolType = e.dataTransfer.getData('application/x-solarcalc-symbol');
        if (!symbolType) return;
        const pt = clientToSvgCoords(e.clientX, e.clientY);
        const { doc: next, node } = addNodeToDocument(doc, symbolType, pt.x - 30, pt.y - 20, snapEnabled);
        commitDoc(next);
        setSelectedNodeIds([node.id]);
        setSelectedWireId(null);
    };

    const handleQuickPlaceSymbol = (symbolType: string) => {
        if (!canEdit) return;
        const offset = (doc.nodes.length % 8) * 30;
        const { doc: next, node } = addNodeToDocument(doc, symbolType, 160 + offset, 140 + offset, snapEnabled);
        commitDoc(next);
        setSelectedNodeIds([node.id]);
    };

    const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
        if (e.target !== svgRef.current && (e.target as HTMLElement).dataset?.canvasBg !== 'true') {
            return;
        }
        const pt = clientToSvgCoords(e.clientX, e.clientY);
        const sx = snapToGrid(pt.x, doc.metadata.gridSize, snapEnabled);
        const sy = snapToGrid(pt.y, doc.metadata.gridSize, snapEnabled);

        if (tool === 'select') {
            setSelectedNodeIds([]);
            setSelectedWireId(null);
            setSelectedCableRunId(null);
            setWireStart(null);
            return;
        }

        if (!canEdit) return;

        if (tool === 'cable_run') {
            setDraftCablePoints((prev) => [...prev, { x: sx, y: sy }]);
            return;
        }

        if (tool === 'calibrate') {
            if (!calibrateStart) {
                setCalibrateStart({ x: pt.x, y: pt.y });
                setImportStatusMsg('Calibration : cliquez maintenant le 2e point de la cote de référence...');
            } else {
                const rawDist = window.prompt(
                    'Distance réelle entre ces 2 points en mètres (ex. 1.5 pour une cote de 150 cm) :',
                    '1.5'
                );
                const realM = rawDist ? parseFloat(rawDist.replace(',', '.')) : NaN;
                if (Number.isFinite(realM) && realM > 0) {
                    const nextPpm = computeCalibratedPixelsPerMeter(calibrateStart, pt, realM);
                    commitDoc({
                        ...doc,
                        architecture: {
                            ...doc.architecture,
                            pixelsPerMeter: nextPpm,
                        },
                    });
                    setImportStatusMsg(`Échelle calibrée : 1 m = ${nextPpm.toFixed(1)} px (${realM} m mesurés).`);
                }
                setCalibrateStart(null);
                setTool('select');
            }
            return;
        }

        if (tool === 'wall') {
            if (!wallStart) {
                setWallStart({ x: sx, y: sy });
            } else {
                const wall = {
                    id: uid('wall'),
                    x1: wallStart.x,
                    y1: wallStart.y,
                    x2: sx,
                    y2: sy,
                    thicknessMm: 200,
                    layerId: 'layer-arch',
                };
                commitDoc({
                    ...doc,
                    architecture: {
                        ...doc.architecture,
                        walls: [...doc.architecture.walls, wall],
                    },
                });
                setWallStart(null);
            }
            return;
        }

        if (tool === 'room') {
            const name = window.prompt('Nom de la pièce (ex. Salon, Local Technique, Bureau) :', 'Pièce ' + (doc.architecture.rooms.length + 1));
            if (!name) return;
            commitDoc({
                ...doc,
                architecture: {
                    ...doc.architecture,
                    rooms: [
                        ...doc.architecture.rooms,
                        { id: uid('room'), name, x: sx, y: sy, width: 200, height: 160, layerId: 'layer-arch' },
                    ],
                },
            });
            setTool('select');
            return;
        }

        if (tool === 'annotation') {
            const text = window.prompt('Texte de l\'annotation :');
            if (!text) return;
            commitDoc({
                ...doc,
                annotations: [
                    ...doc.annotations,
                    { id: uid('ann'), x: sx, y: sy, text, layerId: 'layer-ann', fontSize: 12 },
                ],
            });
            setTool('select');
        }
    };

    const handleWallClick = (wallId: string) => {
        if (!canEdit) return;
        if (tool === 'door' || tool === 'window') {
            commitDoc({
                ...doc,
                architecture: {
                    ...doc.architecture,
                    openings: [
                        ...doc.architecture.openings,
                        {
                            id: uid('open'),
                            wallId,
                            type: tool,
                            offsetRatio: 0.5,
                            widthM: tool === 'door' ? 0.9 : 1.2,
                            layerId: 'layer-arch',
                        },
                    ],
                },
            });
            setTool('select');
        }
    };

    const handlePortClick = (e: React.MouseEvent, nodeId: string, portId: string) => {
        e.stopPropagation();
        if (!canEdit) return;
        if (!wireStart) {
            setWireStart({ nodeId, portId });
            setTool('wire');
        } else {
            const next = connectNodePorts(doc, wireStart.nodeId, wireStart.portId, nodeId, portId);
            commitDoc(next);
            setWireStart(null);
        }
    };

    const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
        const pt = clientToSvgCoords(e.clientX, e.clientY);
        setCursorPt(pt);

        if (dragging && canEdit) {
            const nx = snapToGrid(pt.x - dragging.offsetX, doc.metadata.gridSize, snapEnabled);
            const ny = snapToGrid(pt.y - dragging.offsetY, doc.metadata.gridSize, snapEnabled);
            setDoc((prev) => ({
                ...prev,
                nodes: prev.nodes.map((n) => (n.id === dragging.nodeId ? { ...n, x: nx, y: ny } : n)),
            }));
        }
    };

    const handleMouseUp = () => {
        if (dragging) {
            setDragging(null);
        }
    };

    const triggerDownload = (content: string, filename: string, mime: string) => {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleSaveClick = () => {
        const svg = exportDocumentToSvg(doc);
        onSave({
            document_json: doc,
            netlist_json: netlist,
            bom_extract_json: bom,
            svg_snapshot: svg,
            change_note: changeNote.trim() || 'Mise à jour schéma',
        });
        setChangeNote('');
        setIsDirty(false);
    };

    const handleExportSvg = () => {
        const svg = exportDocumentToSvg(doc);
        triggerDownload(svg, `${doc.metadata.title.replace(/\s+/g, '_')}.svg`, 'image/svg+xml');
    };

    const handleExportDxf = () => {
        const dxf = exportDocumentToDxf(doc);
        triggerDownload(dxf, `${doc.metadata.title.replace(/\s+/g, '_')}.dxf`, 'application/dxf');
    };

    const handleExportPng = async () => {
        try {
            await exportDocumentToPng(doc, `${doc.metadata.title.replace(/\s+/g, '_')}.png`);
        } catch (err) {
            setImportStatusMsg(err instanceof Error ? err.message : 'Échec export PNG.');
        }
    };

    const handleDuplicateSelected = () => {
        if (!selectedNode || !canEdit) return;
        const { doc: next, node } = duplicateNodeInDocument(doc, selectedNode.id);
        if (node) {
            commitDoc(next);
            setSelectedNodeIds([node.id]);
        }
    };

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) redo();
                else undo();
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                redo();
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedNode && canEdit) {
                e.preventDefault();
                handleDuplicateSelected();
            } else if (e.key === 'Escape') {
                setTool('select');
                setWireStart(null);
                setWallStart(null);
                setDraftCablePoints([]);
                setCalibrateStart(null);
            } else if ((e.key === 'Delete' || e.key === 'Backspace') && canEdit) {
                if (selectedNode) {
                    e.preventDefault();
                    commitDoc(deleteNodeAndWires(doc, selectedNode.id));
                    setSelectedNodeIds([]);
                } else if (selectedWire) {
                    e.preventDefault();
                    commitDoc({ ...doc, wires: doc.wires.filter((w) => w.id !== selectedWire.id) });
                    setSelectedWireId(null);
                }
            } else if (e.key.toLowerCase() === 'r' && selectedNode && canEdit) {
                e.preventDefault();
                commitDoc(rotateNode90(doc, selectedNode.id));
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    });

    const handleFloorplanFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || !canEdit) return;

        setImportingPlan(true);
        setImportStatusMsg(null);
        const lower = file.name.toLowerCase();

        try {
            if (lower.endsWith('.dxf')) {
                const text = await file.text();
                const parsed = parseDxfToImportedVectors(text, file.name);
                if (parsed.entityCount === 0) {
                    setImportStatusMsg('Aucune entité géométrique (LINE/LWPOLYLINE/CIRCLE/TEXT) trouvée dans ce fichier DXF.');
                } else {
                    commitDoc({
                        ...doc,
                        architecture: {
                            ...doc.architecture,
                            importedVectors: parsed.vectors,
                            pixelsPerMeter: parsed.suggestedPixelsPerMeter,
                        },
                    });
                    setImportStatusMsg(
                        `DXF importé : ${parsed.entityCount} entités vectorielles. Utilisez « Calibrer échelle » pour ajuster précisément les mètres.`
                    );
                }
                return;
            }

            let uploadFile = file;
            if (lower.endsWith('.pdf')) {
                const { inspectPdfPageCount, renderPdfPageToPngFile } = await import('../importers/pdfImporter');
                const pageCount = await inspectPdfPageCount(file);
                let chosenPage = 1;
                if (pageCount > 1) {
                    const ans = window.prompt(
                        `Ce PDF contient ${pageCount} pages. Quel numéro de page importer (1 à ${pageCount}) ?`,
                        '1'
                    );
                    chosenPage = Math.max(1, Math.min(pageCount, parseInt(ans ?? '1', 10) || 1));
                }
                const rendered = await renderPdfPageToPngFile(file, chosenPage, 2.0);
                uploadFile = rendered.pngFile;
            }

            const fd = new FormData();
            fd.append('file', uploadFile);

            const { data } = await axios.post<{ url: string; filename: string; mime: string }>(
                underlayUploadUrl,
                fd,
                { headers: { 'Content-Type': 'multipart/form-data' } }
            );

            commitDoc({
                ...doc,
                architecture: {
                    ...doc.architecture,
                    underlay: {
                        url: data.url,
                        filename: file.name,
                        x: 20,
                        y: 20,
                        width: 1160,
                        height: 720,
                        opacity: 0.55,
                        visible: true,
                        locked: true,
                        includeInExport: true,
                    },
                },
            });
            setImportStatusMsg(
                `Fond de plan « ${file.name} » importé. Cliquez « Échelle » puis 2 points sur une cote (ex. 150 cm = 1.5 m) pour calibrer les métrés.`
            );
        } catch (err) {
            setImportStatusMsg(
                err instanceof Error ? `Erreur d'import : ${err.message}` : "Erreur lors de l'import du plan."
            );
        } finally {
            setImportingPlan(false);
        }
    };

    const toggleLayer = (id: string, field: 'visible' | 'locked') => {
        setDoc((prev) => ({
            ...prev,
            layers: prev.layers.map((l) => (l.id === id ? { ...l, [field]: !l[field] } : l)),
        }));
    };

    const filteredSymbols = IEC_SYMBOL_LIBRARY.filter((s) => s.category === activeCategory);

    return (
        <div className="flex h-[78vh] min-h-[600px] flex-col overflow-hidden rounded border border-border bg-surface">
            {/* Top CAD Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sidebar-border bg-sidebar px-3 py-2 text-xs text-sidebar-text">
                <div className="flex flex-wrap items-center gap-1">
                    {[
                        { id: 'select' as const, label: 'Sélection', icon: MousePointer2 },
                        { id: 'wire' as const, label: 'Fil', icon: Waypoints },
                        { id: 'cable_run' as const, label: 'Gaine / Câble', icon: Waypoints },
                        { id: 'wall' as const, label: 'Mur', icon: Square },
                        { id: 'room' as const, label: 'Pièce', icon: Plus },
                        { id: 'door' as const, label: 'Porte', icon: Plus },
                        { id: 'window' as const, label: 'Fenêtre', icon: Plus },
                        { id: 'annotation' as const, label: 'Texte', icon: Type },
                        { id: 'calibrate' as const, label: 'Échelle (2 pts)', icon: Ruler },
                    ].map((t) => {
                        const Icon = t.icon;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                    setTool(t.id);
                                    setWireStart(null);
                                    setWallStart(null);
                                    setCalibrateStart(null);
                                    setDraftCablePoints([]);
                                    if (t.id === 'calibrate') {
                                        setImportStatusMsg('Calibration : cliquez le 1er point d\'une cote connue sur le plan...');
                                    } else if (t.id === 'cable_run') {
                                        setImportStatusMsg('Tracé gaine/câble multi-segments : cliquez le long des murs puis cliquez « Terminer tracé » (ou double-clic).');
                                    }
                                }}
                                className={`inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1.5 font-medium transition ${
                                    tool === t.id
                                        ? 'bg-accent text-accent-contrast'
                                        : 'bg-sidebar-surface text-sidebar-text hover:opacity-90'
                                }`}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                {t.label}
                            </button>
                        );
                    })}

                    <span className="mx-1 h-5 w-px bg-sidebar-border" />

                    <button
                        type="button"
                        onClick={undo}
                        disabled={past.length === 0}
                        title="Annuler (Ctrl+Z)"
                        aria-label="Annuler"
                        className="rounded p-1.5 hover:bg-sidebar-surface disabled:opacity-40"
                    >
                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={redo}
                        disabled={future.length === 0}
                        title="Rétablir (Ctrl+Y)"
                        aria-label="Rétablir"
                        className="rounded p-1.5 hover:bg-sidebar-surface disabled:opacity-40"
                    >
                        <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={() => selectedNode && commitDoc(rotateNode90(doc, selectedNode.id))}
                        disabled={!selectedNode || !canEdit}
                        title="Rotation 90° (touche R)"
                        aria-label="Pivoter le composant de 90 degrés"
                        className="rounded p-1.5 hover:bg-sidebar-surface disabled:opacity-40"
                    >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={handleDuplicateSelected}
                        disabled={!selectedNode || !canEdit}
                        title="Dupliquer le composant (Ctrl+D)"
                        aria-label="Dupliquer le composant sélectionné"
                        className="rounded p-1.5 hover:bg-sidebar-surface disabled:opacity-40"
                    >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={() => commitDoc(alignSelectedNodes(doc, selectedNodeIds, 'left'))}
                        disabled={selectedNodeIds.length < 2 || !canEdit}
                        title="Aligner à gauche (Shift+clic multi-sélection)"
                        aria-label="Aligner à gauche"
                        className="rounded p-1.5 hover:bg-sidebar-surface disabled:opacity-40"
                    >
                        <AlignHorizontalJustifyStart className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={() => commitDoc(alignSelectedNodes(doc, selectedNodeIds, 'top'))}
                        disabled={selectedNodeIds.length < 2 || !canEdit}
                        title="Aligner en haut"
                        aria-label="Aligner en haut"
                        className="rounded p-1.5 hover:bg-sidebar-surface disabled:opacity-40"
                    >
                        <AlignVerticalJustifyStart className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <span className="mx-1 h-5 w-px bg-sidebar-border" />

                    <button
                        type="button"
                        onClick={() => {
                            setShowGrid((v) => !v);
                            setSnapEnabled((v) => !v);
                        }}
                        className={`inline-flex items-center gap-1 rounded px-2 py-1 ${
                            snapEnabled ? 'bg-sidebar-surface text-accent' : 'text-sidebar-muted hover:bg-sidebar-surface'
                        }`}
                        title="Grille magnétique"
                    >
                        <Grid className="h-3.5 w-3.5" aria-hidden="true" />
                        Grille
                    </button>
                    <button type="button" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)))} aria-label="Zoom arrière" className="rounded p-1.5 hover:bg-sidebar-surface">
                        <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="font-mono text-[11px] tabular-nums">{Math.round(zoom * 100)}%</span>
                    <button type="button" onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))} aria-label="Zoom avant" className="rounded p-1.5 hover:bg-sidebar-surface">
                        <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                </div>

                {/* Right actions: Panels, Import, Export & Save */}
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setShowLeftPanel((v) => !v)}
                        title="Afficher / masquer la bibliothèque"
                        aria-label="Basculer panneau bibliothèque"
                        className="rounded bg-sidebar-surface p-1.5 text-sidebar-text hover:opacity-90"
                    >
                        <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowRightPanel((v) => !v)}
                        title="Afficher / masquer l'inspecteur"
                        aria-label="Basculer panneau inspecteur"
                        className="rounded bg-sidebar-surface p-1.5 text-sidebar-text hover:opacity-90"
                    >
                        <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {canEdit && (
                        <>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg,.webp,.dxf"
                                onChange={handleFloorplanFileChange}
                                className="hidden"
                            />
                            <button
                                type="button"
                                disabled={importingPlan}
                                onClick={() => fileInputRef.current?.click()}
                                className="inline-flex items-center gap-1 rounded bg-primary px-2.5 py-1.5 font-medium text-primary-contrast hover:bg-primary-hover disabled:opacity-50"
                                title="Importer un plan d'architecte : PDF, PNG, JPG, WebP ou DXF ASCII"
                            >
                                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                                {importingPlan ? 'Import…' : 'Importer Plan'}
                            </button>
                        </>
                    )}
                    <button
                        type="button"
                        onClick={handleExportSvg}
                        className="inline-flex items-center gap-1 rounded bg-sidebar-surface px-2 py-1.5 font-medium hover:opacity-90"
                    >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" /> SVG
                    </button>
                    <button
                        type="button"
                        onClick={handleExportPng}
                        className="inline-flex items-center gap-1 rounded bg-sidebar-surface px-2 py-1.5 font-medium hover:opacity-90"
                    >
                        <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" /> PNG
                    </button>
                    <button
                        type="button"
                        onClick={handleExportDxf}
                        className="inline-flex items-center gap-1 rounded bg-sidebar-surface px-2 py-1.5 font-medium hover:opacity-90"
                    >
                        <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" /> DXF
                    </button>
                    <a
                        href={pdfExportUrl}
                        className="inline-flex items-center gap-1 rounded bg-sidebar-surface px-2 py-1.5 font-medium hover:opacity-90"
                    >
                        <FileDown className="h-3.5 w-3.5" aria-hidden="true" /> PDF
                    </a>
                    {canEdit && (
                        <>
                            {isDirty && (
                                <span className="rounded bg-accent px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-contrast">
                                    Modifié
                                </span>
                            )}
                            <input
                                type="text"
                                aria-label="Note de révision"
                                value={changeNote}
                                onChange={(e) => setChangeNote(e.target.value)}
                                placeholder="Note de révision…"
                                className="w-36 rounded border border-sidebar-border bg-sidebar-surface px-2 py-1 text-xs text-sidebar-text placeholder:text-sidebar-muted focus:border-accent"
                            />
                            <button
                                type="button"
                                disabled={saving}
                                onClick={handleSaveClick}
                                className="inline-flex items-center gap-1 rounded bg-accent px-3 py-1.5 font-semibold text-accent-contrast hover:bg-warning disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                                {saving ? 'Sauvegarde…' : 'Enregistrer'}
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Status / Calibration Banner */}
            {(importStatusMsg || draftCablePoints.length > 0) && (
                <div className="flex items-center justify-between border-b border-info/30 bg-info-soft px-3 py-1.5 text-xs text-text">
                    <span>
                        {draftCablePoints.length > 0
                            ? `Tracé câble en cours (${draftCablePoints.length} point(s)) — cliquez le long des murs puis validez.`
                            : importStatusMsg}
                    </span>
                    <div className="flex items-center gap-2">
                        {draftCablePoints.length >= 2 && (
                            <button
                                type="button"
                                onClick={finalizeCableRun}
                                className="rounded bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-contrast hover:bg-warning"
                            >
                                Terminer tracé
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                setImportStatusMsg(null);
                                setDraftCablePoints([]);
                            }}
                            className="ml-2 text-[11px] font-semibold text-primary hover:underline"
                        >
                            Fermer
                        </button>
                    </div>
                </div>
            )}

            {/* 3-pane Workspace */}
            <div className="flex min-h-0 flex-1">
                {/* Left Palette & Layers */}
                {showLeftPanel && (
                <div className="flex w-60 shrink-0 flex-col border-r border-border bg-bg">
                    <div className="border-b border-border p-2.5">
                        <div className="mb-1.5 text-[10px] font-semibold text-muted uppercase">
                            Bibliothèque IEC (glisser ou cliquer)
                        </div>
                        <select
                            aria-label="Catégorie de symboles IEC"
                            value={activeCategory}
                            onChange={(e) => setActiveCategory(e.target.value)}
                            className="w-full rounded border border-border-strong bg-surface px-2 py-1.5 text-xs text-text"
                        >
                            {Object.entries(categoryLabels).map(([k, v]) => (
                                <option key={k} value={k}>
                                    {v}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
                        {filteredSymbols.map((sym) => (
                            <div
                                key={sym.type}
                                draggable={canEdit}
                                onDragStart={(e) => e.dataTransfer.setData('application/x-solarcalc-symbol', sym.type)}
                                onClick={() => handleQuickPlaceSymbol(sym.type)}
                                className="flex cursor-grab items-center justify-between rounded border border-border bg-surface px-2.5 py-2 text-xs transition hover:border-accent hover:bg-accent-soft/50"
                            >
                                <span className="font-medium text-text">{sym.name}</span>
                                <span className="font-mono text-[10px] text-muted">{sym.prefix}</span>
                            </div>
                        ))}
                    </div>

                    {/* Underlay & Scale Panel */}
                    {(doc.architecture.underlay || doc.architecture.importedVectors) && (
                        <div className="border-t border-border bg-accent-soft/50 p-2.5 text-[11px]">
                            <div className="mb-1.5 flex items-center justify-between font-semibold text-text">
                                <span>Fond de plan &amp; Échelle</span>
                                <span className="font-mono text-[10px] text-accent">1m = {ppm.toFixed(1)}px</span>
                            </div>
                            {doc.architecture.underlay && (
                                <div className="space-y-1.5">
                                    <div className="truncate text-[10px] text-muted" title={doc.architecture.underlay.filename}>
                                        {doc.architecture.underlay.filename}
                                    </div>
                                    <label className="flex items-center justify-between gap-2 text-[10px] text-muted">
                                        <span>Opacité ({Math.round(doc.architecture.underlay.opacity * 100)}%)</span>
                                        <input
                                            type="range"
                                            min={10}
                                            max={100}
                                            value={Math.round(doc.architecture.underlay.opacity * 100)}
                                            onChange={(e) => {
                                                const op = Number(e.target.value) / 100;
                                                setDoc((prev) => ({
                                                    ...prev,
                                                    architecture: {
                                                        ...prev.architecture,
                                                        underlay: prev.architecture.underlay
                                                            ? { ...prev.architecture.underlay, opacity: op }
                                                            : null,
                                                    },
                                                }));
                                            }}
                                            className="w-24 accent-accent"
                                        />
                                    </label>
                                    {canEdit && (
                                        <div className="space-y-1.5 pt-1">
                                            <div className="grid grid-cols-3 gap-1 text-[10px]">
                                                <label className="text-muted">
                                                    X
                                                    <input
                                                        type="number"
                                                        step={10}
                                                        value={doc.architecture.underlay.x}
                                                        onChange={(e) =>
                                                            setDoc((prev) => ({
                                                                ...prev,
                                                                architecture: {
                                                                    ...prev.architecture,
                                                                    underlay: prev.architecture.underlay
                                                                        ? { ...prev.architecture.underlay, x: Number(e.target.value) }
                                                                        : null,
                                                                },
                                                            }))
                                                        }
                                                        className="mt-0.5 w-full rounded border border-border-strong bg-surface px-1 py-0.5 font-mono text-text"
                                                    />
                                                </label>
                                                <label className="text-muted">
                                                    Y
                                                    <input
                                                        type="number"
                                                        step={10}
                                                        value={doc.architecture.underlay.y}
                                                        onChange={(e) =>
                                                            setDoc((prev) => ({
                                                                ...prev,
                                                                architecture: {
                                                                    ...prev.architecture,
                                                                    underlay: prev.architecture.underlay
                                                                        ? { ...prev.architecture.underlay, y: Number(e.target.value) }
                                                                        : null,
                                                                },
                                                            }))
                                                        }
                                                        className="mt-0.5 w-full rounded border border-border-strong bg-surface px-1 py-0.5 font-mono text-text"
                                                    />
                                                </label>
                                                <label className="text-muted">
                                                    Larg.
                                                    <input
                                                        type="number"
                                                        step={20}
                                                        min={100}
                                                        value={doc.architecture.underlay.width}
                                                        onChange={(e) => {
                                                            const nw = Math.max(100, Number(e.target.value));
                                                            const ratio = doc.architecture.underlay
                                                                ? doc.architecture.underlay.height / Math.max(1, doc.architecture.underlay.width)
                                                                : 0.62;
                                                            setDoc((prev) => ({
                                                                ...prev,
                                                                architecture: {
                                                                    ...prev.architecture,
                                                                    underlay: prev.architecture.underlay
                                                                        ? { ...prev.architecture.underlay, width: nw, height: Math.round(nw * ratio) }
                                                                        : null,
                                                                },
                                                            }));
                                                        }}
                                                        className="mt-0.5 w-full rounded border border-border-strong bg-surface px-1 py-0.5 font-mono text-text"
                                                    />
                                                </label>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setDoc((prev) => ({
                                                            ...prev,
                                                            architecture: {
                                                                ...prev.architecture,
                                                                underlay: prev.architecture.underlay
                                                                    ? {
                                                                          ...prev.architecture.underlay,
                                                                          rotationDeg: ((((prev.architecture.underlay.rotationDeg ?? 0) + 90) % 360) as 0 | 90 | 180 | 270),
                                                                      }
                                                                    : null,
                                                            },
                                                        }))
                                                    }
                                                    className="rounded border border-border-strong bg-surface px-2 py-0.5 text-[10px] font-medium text-text hover:bg-surface-raised"
                                                >
                                                    Pivoter 90° ({doc.architecture.underlay.rotationDeg ?? 0}°)
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        commitDoc({
                                                            ...doc,
                                                            architecture: { ...doc.architecture, underlay: null },
                                                        })
                                                    }
                                                    className="text-[10px] font-medium text-danger hover:underline"
                                                >
                                                    Retirer
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                            {doc.architecture.importedVectors && (
                                <div className="mt-1 flex items-center justify-between text-[10px] text-muted">
                                    <span className="truncate">DXF: {doc.architecture.importedVectors.sourceFilename}</span>
                                    {canEdit && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                commitDoc({
                                                    ...doc,
                                                    architecture: { ...doc.architecture, importedVectors: null },
                                                })
                                            }
                                            className="text-danger hover:underline"
                                        >
                                            Effacer
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Layers */}
                    <div className="border-t border-border bg-surface p-2.5">
                        <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold text-muted uppercase">
                            <Layers className="h-3.5 w-3.5" aria-hidden="true" /> Calques
                        </div>
                        <div className="space-y-1">
                            {doc.layers.map((layer) => (
                                <div key={layer.id} className="flex items-center justify-between text-[11px]">
                                    <span className="flex items-center gap-1.5 truncate">
                                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: layer.color }} />
                                        <span className="truncate text-text">{layer.name}</span>
                                    </span>
                                    <span className="flex items-center gap-1">
                                        <button type="button" onClick={() => toggleLayer(layer.id, 'visible')} aria-label={`Visibilité ${layer.name}`} className="text-muted hover:text-text">
                                            {layer.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 opacity-40" />}
                                        </button>
                                        <button type="button" onClick={() => toggleLayer(layer.id, 'locked')} aria-label={`Verrouillage ${layer.name}`} className="text-muted hover:text-text">
                                            {layer.locked ? <Lock className="h-3 w-3 text-accent" /> : <Unlock className="h-3 w-3 opacity-40" />}
                                        </button>
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
                )}

                {/* Center SVG Canvas */}
                <div className="relative flex-1 overflow-auto bg-surface-raised p-4">
                    <svg
                        ref={svgRef}
                        width={1200 * zoom}
                        height={760 * zoom}
                        viewBox="0 0 1200 760"
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={handleCanvasDrop}
                        onClick={handleCanvasClick}
                        onDoubleClick={() => {
                            if (tool === 'cable_run' && draftCablePoints.length >= 2) {
                                finalizeCableRun();
                            }
                        }}
                        onMouseMove={handleMouseMove}
                        onMouseUp={handleMouseUp}
                        className="rounded border border-border-strong bg-surface"
                    >
                        <defs>
                            <pattern id="solarcalc-grid" width={doc.metadata.gridSize} height={doc.metadata.gridSize} patternUnits="userSpaceOnUse">
                                <path d={`M ${doc.metadata.gridSize} 0 L 0 0 0 ${doc.metadata.gridSize}`} fill="none" stroke="#e2e8f0" strokeWidth="0.7" />
                            </pattern>
                        </defs>

                        <rect
                            data-canvas-bg="true"
                            x={0}
                            y={0}
                            width={1200}
                            height={760}
                            fill={showGrid ? 'url(#solarcalc-grid)' : '#ffffff'}
                        />

                        {/* Architecture Layer */}
                        {visibleLayers.has('layer-arch') && (
                            <g>
                                {doc.architecture.underlay && doc.architecture.underlay.visible && (
                                    <image
                                        data-canvas-bg="true"
                                        href={doc.architecture.underlay.url}
                                        x={doc.architecture.underlay.x}
                                        y={doc.architecture.underlay.y}
                                        width={doc.architecture.underlay.width}
                                        height={doc.architecture.underlay.height}
                                        opacity={doc.architecture.underlay.opacity}
                                        preserveAspectRatio="xMidYMid meet"
                                        transform={
                                            doc.architecture.underlay.rotationDeg
                                                ? `rotate(${doc.architecture.underlay.rotationDeg} ${doc.architecture.underlay.x + doc.architecture.underlay.width / 2} ${doc.architecture.underlay.y + doc.architecture.underlay.height / 2})`
                                                : undefined
                                        }
                                        style={{ pointerEvents: tool === 'calibrate' || tool === 'wall' || tool === 'room' || tool === 'cable_run' ? 'all' : 'none' }}
                                    />
                                )}
                                {doc.architecture.importedVectors && (
                                    <g style={{ pointerEvents: 'none' }}>
                                        {doc.architecture.importedVectors.lines.map((l, idx) => (
                                            <line key={`dl-${idx}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="#475569" strokeWidth={0.9} />
                                        ))}
                                        {doc.architecture.importedVectors.circles.map((c, idx) => (
                                            <circle key={`dc-${idx}`} cx={c.cx} cy={c.cy} r={c.r} fill="none" stroke="#475569" strokeWidth={0.9} />
                                        ))}
                                        {doc.architecture.importedVectors.texts.map((t, idx) => (
                                            <text key={`dt-${idx}`} x={t.x} y={t.y} fontSize={t.size ?? 9} fill="#64748b">
                                                {t.text}
                                            </text>
                                        ))}
                                    </g>
                                )}
                                {doc.architecture.rooms.map((room) => (
                                    <g key={room.id}>
                                        <rect
                                            x={room.x}
                                            y={room.y}
                                            width={room.width}
                                            height={room.height}
                                            fill="#f8fafc"
                                            fillOpacity={0.5}
                                            stroke="#94a3b8"
                                            strokeDasharray="6,4"
                                        />
                                        <text x={room.x + room.width / 2} y={room.y + room.height / 2} textAnchor="middle" fontSize={11} fill="#475569">
                                            {room.name} ({roomAreaSqMeters(room.width, room.height, ppm)} m²)
                                        </text>
                                    </g>
                                ))}
                                {doc.architecture.walls.map((wall) => (
                                    <g key={wall.id} onClick={() => handleWallClick(wall.id)} className="cursor-pointer">
                                        <line
                                            x1={wall.x1}
                                            y1={wall.y1}
                                            x2={wall.x2}
                                            y2={wall.y2}
                                            stroke="#1e293b"
                                            strokeWidth={6}
                                            strokeLinecap="square"
                                        />
                                        <text
                                            x={(wall.x1 + wall.x2) / 2}
                                            y={(wall.y1 + wall.y2) / 2 - 8}
                                            textAnchor="middle"
                                            fontSize={10}
                                            fill="#475569"
                                        >
                                            {wallLengthMeters(wall, ppm)} m
                                        </text>
                                    </g>
                                ))}
                                {doc.architecture.openings.map((op) => {
                                    const wall = doc.architecture.walls.find((w) => w.id === op.wallId);
                                    if (!wall) return null;
                                    const cx = wall.x1 + (wall.x2 - wall.x1) * op.offsetRatio;
                                    const cy = wall.y1 + (wall.y2 - wall.y1) * op.offsetRatio;
                                    const col = op.type === 'door' ? '#d97706' : '#0284c7';
                                    return (
                                        <g key={op.id}>
                                            <circle cx={cx} cy={cy} r={9} fill="#ffffff" stroke={col} strokeWidth={2} />
                                            <text x={cx} y={cy + 3} textAnchor="middle" fontSize={9} fontWeight="bold" fill={col}>
                                                {op.type === 'door' ? 'P' : 'F'}
                                            </text>
                                        </g>
                                    );
                                })}
                            </g>
                        )}

                        {/* Live calibration ruler preview */}
                        {calibrateStart && (
                            <g>
                                <circle cx={calibrateStart.x} cy={calibrateStart.y} r={5} fill="#0284c7" />
                                <line
                                    x1={calibrateStart.x}
                                    y1={calibrateStart.y}
                                    x2={cursorPt.x}
                                    y2={cursorPt.y}
                                    stroke="#0284c7"
                                    strokeWidth={2}
                                    strokeDasharray="5,3"
                                />
                            </g>
                        )}

                        {/* Live wall preview */}
                        {wallStart && (
                            <line
                                x1={wallStart.x}
                                y1={wallStart.y}
                                x2={snapToGrid(cursorPt.x, doc.metadata.gridSize, snapEnabled)}
                                y2={snapToGrid(cursorPt.y, doc.metadata.gridSize, snapEnabled)}
                                stroke="#f59e0b"
                                strokeWidth={4}
                                strokeDasharray="6,4"
                            />
                        )}

                        {/* Wires */}
                        {doc.wires.map((wire) => {
                            if (!visibleLayers.has(wire.layerId)) return null;
                            const fromNode = nodeMap.get(wire.fromNodeId);
                            const toNode = nodeMap.get(wire.toNodeId);
                            if (!fromNode || !toNode) return null;
                            const fromPort = getSymbolDefinition(fromNode.symbolType)?.ports.find((p) => p.id === wire.fromPortId);
                            const toPort = getSymbolDefinition(toNode.symbolType)?.ports.find((p) => p.id === wire.toPortId);
                            if (!fromPort || !toPort) return null;

                            const pts = computeOrthogonalPoints(
                                getPortWorldPosition(fromNode, fromPort),
                                getPortWorldPosition(toNode, toPort)
                            );
                            const poly = pts.map((p) => `${p.x},${p.y}`).join(' ');
                            const color =
                                wire.domain === 'DC'
                                    ? '#d97706'
                                    : wire.domain === 'PE'
                                      ? '#15803d'
                                      : wire.domain === 'CONTROL'
                                        ? '#7c3aed'
                                        : '#0284c7';
                            const isSel = selectedWireId === wire.id;

                            return (
                                <g
                                    key={wire.id}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedWireId(wire.id);
                                        setSelectedNodeIds([]);
                                    }}
                                    className="cursor-pointer"
                                >
                                    <polyline points={poly} fill="none" stroke="transparent" strokeWidth={10} />
                                    <polyline points={poly} fill="none" stroke={isSel ? '#ef4444' : color} strokeWidth={isSel ? 3 : 2} />
                                    {(wire.label || wire.cableSpec) && (
                                        <text x={pts[1].x + 5} y={(pts[1].y + pts[2].y) / 2} fontSize={9} fill="#475569">
                                            {[wire.label, wire.cableSpec].filter(Boolean).join(' · ')}
                                        </text>
                                    )}
                                </g>
                            );
                        })}

                        {/* Multi-segment architectural cable runs */}
                        {(doc.cableRuns ?? []).map((run) => {
                            if (!visibleLayers.has(run.layerId) || run.points.length < 2) return null;
                            const poly = run.points.map((p) => `${p.x},${p.y}`).join(' ');
                            const color =
                                run.domain === 'DC'
                                    ? '#d97706'
                                    : run.domain === 'PE'
                                      ? '#15803d'
                                      : run.domain === 'CONTROL'
                                        ? '#7c3aed'
                                        : '#0284c7';
                            const isSel = selectedCableRunId === run.id;
                            const midPt = run.points[Math.floor(run.points.length / 2)];
                            const meters = cableRunLengthMeters(run, ppm);

                            return (
                                <g
                                    key={run.id}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedCableRunId(run.id);
                                        setSelectedNodeIds([]);
                                        setSelectedWireId(null);
                                    }}
                                    className="cursor-pointer"
                                >
                                    <polyline points={poly} fill="none" stroke="transparent" strokeWidth={10} />
                                    <polyline
                                        points={poly}
                                        fill="none"
                                        stroke={isSel ? '#ef4444' : color}
                                        strokeWidth={isSel ? 3.2 : 2.2}
                                        strokeDasharray="6,3"
                                    />
                                    <text x={midPt.x + 5} y={midPt.y - 5} fontSize={9} fontWeight={600} fill={color}>
                                        {run.label || run.cableSpec} ({meters} m)
                                    </text>
                                </g>
                            );
                        })}

                        {/* Live polyline cable run preview */}
                        {draftCablePoints.length > 0 && (
                            <polyline
                                points={[
                                    ...draftCablePoints,
                                    {
                                        x: snapToGrid(cursorPt.x, doc.metadata.gridSize, snapEnabled),
                                        y: snapToGrid(cursorPt.y, doc.metadata.gridSize, snapEnabled),
                                    },
                                ]
                                    .map((p) => `${p.x},${p.y}`)
                                    .join(' ')}
                                fill="none"
                                stroke="#f59e0b"
                                strokeWidth={2.5}
                                strokeDasharray="5,3"
                            />
                        )}

                        {/* Live wire preview */}
                        {wireStart && (() => {
                            const n = nodeMap.get(wireStart.nodeId);
                            const p = n ? getSymbolDefinition(n.symbolType)?.ports.find((x) => x.id === wireStart.portId) : undefined;
                            if (!n || !p) return null;
                            const start = getPortWorldPosition(n, p);
                            const pts = computeOrthogonalPoints(start, cursorPt);
                            return (
                                <polyline
                                    points={pts.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                                    fill="none"
                                    stroke="#f59e0b"
                                    strokeWidth={2}
                                    strokeDasharray="4,3"
                                />
                            );
                        })()}

                        {/* Nodes */}
                        {doc.nodes.map((node) => {
                            if (!visibleLayers.has(node.layerId)) return null;
                            const def = getSymbolDefinition(node.symbolType);
                            if (!def) return null;
                            const isSel = selectedNodeIds.includes(node.id);
                            const locked = lockedLayers.has(node.layerId);
                            const cx = def.width / 2;
                            const cy = def.height / 2;

                            return (
                                <g key={node.id}>
                                    <g
                                        transform={`translate(${node.x},${node.y}) rotate(${node.rotation} ${cx} ${cy})`}
                                        onMouseDown={(e) => {
                                            e.stopPropagation();
                                            if (tool !== 'select') return;
                                            if (e.shiftKey) {
                                                setSelectedNodeIds((prev) =>
                                                    prev.includes(node.id) ? prev.filter((id) => id !== node.id) : [...prev, node.id]
                                                );
                                            } else {
                                                setSelectedNodeIds([node.id]);
                                            }
                                            setSelectedWireId(null);
                                            if (canEdit && !locked) {
                                                const pt = clientToSvgCoords(e.clientX, e.clientY);
                                                setDragging({ nodeId: node.id, offsetX: pt.x - node.x, offsetY: pt.y - node.y });
                                            }
                                        }}
                                        className={locked ? 'cursor-not-allowed' : 'cursor-move'}
                                    >
                                        {isSel && (
                                            <rect
                                                x={-4}
                                                y={-4}
                                                width={def.width + 8}
                                                height={def.height + 8}
                                                fill="none"
                                                stroke="#f59e0b"
                                                strokeWidth={2}
                                                strokeDasharray="4,2"
                                                rx={4}
                                            />
                                        )}
                                        {def.primitives.map((prim, idx) => {
                                            if (prim.kind === 'rect') {
                                                return <rect key={idx} x={prim.x} y={prim.y} width={prim.w} height={prim.h} fill={prim.fill ?? 'none'} stroke={prim.stroke ?? '#0f172a'} strokeWidth={1.5} />;
                                            }
                                            if (prim.kind === 'line') {
                                                return <line key={idx} x1={prim.x1} y1={prim.y1} x2={prim.x2} y2={prim.y2} stroke={prim.stroke ?? '#0f172a'} strokeWidth={1.5} strokeDasharray={prim.dash ? '3,2' : undefined} />;
                                            }
                                            if (prim.kind === 'circle') {
                                                return <circle key={idx} cx={prim.cx} cy={prim.cy} r={prim.r} fill={prim.fill ?? 'none'} stroke={prim.stroke ?? '#0f172a'} strokeWidth={1.5} />;
                                            }
                                            return (
                                                <text key={idx} x={prim.x} y={prim.y} fontSize={prim.size ?? 10} textAnchor={prim.anchor ?? 'start'} fill="#0f172a" fontWeight={600}>
                                                    {prim.text}
                                                </text>
                                            );
                                        })}
                                    </g>

                                    {/* Designation label */}
                                    <text x={node.x + cx} y={node.y - 6} textAnchor="middle" fontSize={10} fontWeight={700} fill="#0f172a">
                                        {node.designation}
                                    </text>

                                    {/* Real interactive electrical ports */}
                                    {def.ports.map((port) => {
                                        const wp = getPortWorldPosition(node, port);
                                        const isStart = wireStart?.nodeId === node.id && wireStart?.portId === port.id;
                                        return (
                                            <circle
                                                key={port.id}
                                                cx={wp.x}
                                                cy={wp.y}
                                                r={isStart ? 6 : 4.5}
                                                fill={isStart ? '#f59e0b' : '#ffffff'}
                                                stroke={port.domain === 'DC' ? '#d97706' : port.domain === 'PE' ? '#15803d' : '#0284c7'}
                                                strokeWidth={2}
                                                onClick={(e) => handlePortClick(e, node.id, port.id)}
                                                className="cursor-crosshair"
                                            >
                                                <title>{`${node.designation}.${port.label} (${port.domain})`}</title>
                                            </circle>
                                        );
                                    })}
                                </g>
                            );
                        })}

                        {/* Annotations */}
                        {visibleLayers.has('layer-ann') &&
                            doc.annotations.map((ann) => (
                                <text key={ann.id} x={ann.x} y={ann.y} fontSize={ann.fontSize} fill="#334155">
                                    {ann.text}
                                </text>
                            ))}
                    </svg>
                </div>

                {/* Right Properties, Netlist & BOM Inspector */}
                {showRightPanel && (
                <div className="flex w-72 shrink-0 flex-col divide-y divide-border overflow-y-auto border-l border-border bg-surface text-xs">
                    <div className="p-3.5">
                        <div className="mb-2 text-[10px] font-semibold text-muted uppercase">Propriétés</div>
                        {selectedNode ? (
                            <div className="space-y-2.5">
                                <div>
                                    <label className="block text-[11px] font-medium text-muted">Repère</label>
                                    <input
                                        type="text"
                                        disabled={!canEdit}
                                        value={selectedNode.designation}
                                        onChange={(e) => {
                                            setIsDirty(true);
                                            setDoc((prev) => ({
                                                ...prev,
                                                nodes: prev.nodes.map((n) =>
                                                    n.id === selectedNode.id ? { ...n, designation: e.target.value } : n
                                                ),
                                            }));
                                        }}
                                        className="mt-0.5 w-full rounded border border-border-strong bg-surface px-2 py-1 font-mono text-xs text-text"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-medium text-muted">Libellé</label>
                                    <input
                                        type="text"
                                        disabled={!canEdit}
                                        value={selectedNode.label}
                                        onChange={(e) => {
                                            setIsDirty(true);
                                            setDoc((prev) => ({
                                                ...prev,
                                                nodes: prev.nodes.map((n) =>
                                                    n.id === selectedNode.id ? { ...n, label: e.target.value } : n
                                                ),
                                            }));
                                        }}
                                        className="mt-0.5 w-full rounded border border-border-strong bg-surface px-2 py-1 text-xs text-text"
                                    />
                                </div>
                                {Object.entries(selectedNode.props).map(([k, v]) => (
                                    <div key={k}>
                                        <label className="block text-[11px] font-medium text-muted">{k}</label>
                                        <input
                                            type="text"
                                            disabled={!canEdit}
                                            value={v}
                                            onChange={(e) => {
                                                setIsDirty(true);
                                                setDoc((prev) => ({
                                                    ...prev,
                                                    nodes: prev.nodes.map((n) =>
                                                        n.id === selectedNode.id
                                                            ? { ...n, props: { ...n.props, [k]: e.target.value } }
                                                            : n
                                                    ),
                                                }));
                                            }}
                                            className="mt-0.5 w-full rounded border border-border-strong bg-surface px-2 py-1 text-xs text-text"
                                        />
                                    </div>
                                ))}
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            commitDoc(deleteNodeAndWires(doc, selectedNode.id));
                                            setSelectedNodeIds([]);
                                        }}
                                        className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded border border-danger/30 bg-danger-soft px-2.5 py-1.5 font-medium text-danger hover:opacity-90"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Supprimer ce composant
                                    </button>
                                )}
                            </div>
                        ) : selectedWire ? (
                            <div className="space-y-2.5">
                                <div className="font-mono text-xs text-muted">Domaine : {selectedWire.domain}</div>
                                <div>
                                    <label className="block text-xs font-medium text-text">Repère / Polarité conducteur</label>
                                    <input
                                        type="text"
                                        disabled={!canEdit}
                                        value={selectedWire.label}
                                        onChange={(e) => {
                                            setIsDirty(true);
                                            setDoc((prev) => ({
                                                ...prev,
                                                wires: prev.wires.map((w) =>
                                                    w.id === selectedWire.id ? { ...w, label: e.target.value } : w
                                                ),
                                            }));
                                        }}
                                        placeholder="Ex. L1/N/PE ou PV+"
                                        className="mt-0.5 w-full rounded border border-border-strong bg-surface px-2 py-1 font-mono text-xs text-text"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-text">Spécification câble</label>
                                    <input
                                        type="text"
                                        disabled={!canEdit}
                                        value={selectedWire.cableSpec}
                                        onChange={(e) => {
                                            setIsDirty(true);
                                            setDoc((prev) => ({
                                                ...prev,
                                                wires: prev.wires.map((w) =>
                                                    w.id === selectedWire.id ? { ...w, cableSpec: e.target.value } : w
                                                ),
                                            }));
                                        }}
                                        className="mt-0.5 w-full rounded border border-border-strong bg-surface px-2 py-1 font-mono text-xs text-text"
                                    />
                                </div>
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            commitDoc({ ...doc, wires: doc.wires.filter((w) => w.id !== selectedWire.id) });
                                            setSelectedWireId(null);
                                        }}
                                        className="inline-flex w-full items-center justify-center gap-1 rounded border border-danger/30 bg-danger-soft px-2.5 py-1.5 font-medium text-danger hover:opacity-90"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Supprimer le conducteur
                                    </button>
                                )}
                            </div>
                        ) : selectedCableRun ? (
                            <div className="space-y-2.5">
                                <div className="font-mono text-[11px] font-semibold text-primary">
                                    Gaine / Câble : {cableRunLengthMeters(selectedCableRun, ppm)} m
                                </div>
                                <div>
                                    <label className="block text-[11px] font-medium text-muted">Libellé / Circuit</label>
                                    <input
                                        type="text"
                                        disabled={!canEdit}
                                        value={selectedCableRun.label}
                                        onChange={(e) => {
                                            setIsDirty(true);
                                            setDoc((prev) => ({
                                                ...prev,
                                                cableRuns: (prev.cableRuns ?? []).map((c) =>
                                                    c.id === selectedCableRun.id ? { ...c, label: e.target.value } : c
                                                ),
                                            }));
                                        }}
                                        className="mt-0.5 w-full rounded border border-border-strong bg-surface px-2 py-1 text-xs text-text"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-medium text-muted">Section / Type câble</label>
                                    <input
                                        type="text"
                                        disabled={!canEdit}
                                        value={selectedCableRun.cableSpec}
                                        onChange={(e) => {
                                            setIsDirty(true);
                                            setDoc((prev) => ({
                                                ...prev,
                                                cableRuns: (prev.cableRuns ?? []).map((c) =>
                                                    c.id === selectedCableRun.id ? { ...c, cableSpec: e.target.value } : c
                                                ),
                                            }));
                                        }}
                                        className="mt-0.5 w-full rounded border border-border-strong bg-surface px-2 py-1 font-mono text-xs text-text"
                                    />
                                </div>
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            commitDoc({
                                                ...doc,
                                                cableRuns: (doc.cableRuns ?? []).filter((c) => c.id !== selectedCableRun.id),
                                            });
                                            setSelectedCableRunId(null);
                                        }}
                                        className="inline-flex w-full items-center justify-center gap-1 rounded border border-danger/30 bg-danger-soft px-2.5 py-1.5 font-medium text-danger hover:opacity-90"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Supprimer le tracé
                                    </button>
                                )}
                            </div>
                        ) : (
                            <p className="text-muted">
                                Cliquez sur un symbole ou un fil pour éditer ses propriétés. Cliquez sur deux ports pour créer une connexion électrique réelle.
                            </p>
                        )}
                    </div>

                    {/* Live Netlist Validation */}
                    <div className="p-3.5">
                        <div className="mb-2 flex items-center justify-between font-mono text-[11px] font-semibold text-muted uppercase">
                            <span>Vérifications &amp; Netlist</span>
                            <span>{netlist.connections.length} liaison(s)</span>
                        </div>
                        {netlist.warnings.length > 0 && (
                            <div className="mb-2 space-y-1.5 rounded border border-warning/40 bg-warning-soft p-2.5 text-xs text-text">
                                {netlist.warnings.map((w, i) => (
                                    <div key={i} className="flex items-start gap-1.5">
                                        <AlertTriangle
                                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                                w.severity === 'error' ? 'text-danger' : 'text-warning'
                                            }`}
                                            aria-hidden="true"
                                        />
                                        <span>
                                            <strong className="font-mono text-[11px]">[{w.code}]</strong> {w.message}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                        <p className="mb-2 text-[11px] text-muted">
                            Aide à la vérification uniquement : un schéma sans alerte ne vaut pas attestation de conformité normative.
                        </p>
                        <div className="max-h-32 space-y-1 overflow-y-auto font-mono text-[10px] text-muted">
                            {netlist.connections.map((c) => (
                                <div key={c.wireId} className="truncate">
                                    {c.from} → {c.to} ({(c.lengthPx / ppm).toFixed(1)} m)
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Live Calibrated Cable Totals */}
                    {netlist.cableTotals.length > 0 && (
                        <div className="p-3.5">
                            <div className="mb-2 text-[10px] font-semibold text-muted uppercase">
                                Métré câbles calibré (m)
                            </div>
                            <div className="space-y-1 text-[11px]">
                                {netlist.cableTotals.map((ct) => (
                                    <div key={`${ct.domain}-${ct.cableSpec}`} className="flex items-center justify-between gap-2">
                                        <span className="truncate font-mono text-[10px] text-text">{ct.cableSpec}</span>
                                        <span className="shrink-0 font-mono font-semibold text-primary tabular-nums">{ct.totalMeters} m</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Live BOM Extract */}
                    <div className="p-3.5">
                        <div className="mb-2 text-[10px] font-semibold text-muted uppercase">
                            Nomenclature extraite ({bom.length})
                        </div>
                        <div className="space-y-1 text-[11px]">
                            {bom.length === 0 ? (
                                <span className="text-muted">Aucun composant placé.</span>
                            ) : (
                                bom.map((row) => (
                                    <div key={row.symbolType} className="flex items-center justify-between">
                                        <span className="truncate text-text">{row.name}</span>
                                        <span className="font-mono font-semibold text-text tabular-nums">×{row.quantity}</span>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
                )}
            </div>
        </div>
    );
}
