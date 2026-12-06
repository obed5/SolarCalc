import { getSymbolDefinition } from '../symbols/iecLibrary';
import type {
    DiagramDocument,
    NetlistWarning,
    SchematicNode,
    StudyCheckContext,
} from './types';

function parseNumericWithUnit(raw: string | undefined, unitPattern: RegExp): number | null {
    if (!raw) return null;
    const normalized = raw.replace(',', '.');
    const match = normalized.match(unitPattern);
    if (!match) return null;
    const num = Number(match[1]);
    return Number.isFinite(num) ? num : null;
}

function parseVoltageV(node: SchematicNode): number | null {
    const raw = node.props.voltage ?? node.props.spec;
    return parseNumericWithUnit(raw, /(\d+(?:\.\d+)?)\s*(?:v|vac|vdc)\b/i);
}

function parseCurrentA(node: SchematicNode): number | null {
    const raw = node.props.current ?? node.props.rating ?? node.props.spec;
    return parseNumericWithUnit(raw, /(\d+(?:\.\d+)?)\s*a\b/i);
}

function parsePowerKw(node: SchematicNode): number | null {
    const raw = node.props.power;
    if (!raw) return null;
    const kw = parseNumericWithUnit(raw, /(\d+(?:\.\d+)?)\s*(?:kwc|kw|kva)\b/i);
    if (kw !== null) return kw;
    const w = parseNumericWithUnit(raw, /(\d+(?:\.\d+)?)\s*(?:wc|w|va)\b/i);
    return w !== null ? w / 1000 : null;
}

/**
 * Runs 10 comprehensive electrical & topological consistency checks on a DiagramDocument.
 * NOTE: Passing these automated checks assists design quality and does NOT constitute
 * regulatory certification (IEC 60364 / NF C 15-100 / IEC 62548).
 */
export function runExtendedSchematicChecks(
    doc: DiagramDocument,
    studyContext?: StudyCheckContext | null
): NetlistWarning[] {
    const warnings: NetlistWarning[] = [];
    const nodeMap = new Map(doc.nodes.map((n) => [n.id, n]));
    const connectedNodeIds = new Set<string>();
    const adjacency = new Map<string, Set<string>>();

    for (const n of doc.nodes) {
        adjacency.set(n.id, new Set());
    }

    // 1. Duplicate designations check
    const designationCounts = new Map<string, SchematicNode[]>();
    for (const n of doc.nodes) {
        const key = n.designation.trim().toUpperCase();
        if (!key) continue;
        const list = designationCounts.get(key) ?? [];
        list.push(n);
        designationCounts.set(key, list);
    }
    for (const [des, list] of designationCounts.entries()) {
        if (list.length > 1) {
            warnings.push({
                code: 'DUPLICATE_DESIGNATION',
                severity: 'warning',
                message: `Repère dupliqué « ${des} » utilisé sur ${list.length} composants. Chaque appareil doit avoir un repère unique.`,
                nodeId: list[1].id,
            });
        }
    }

    // 2. Wire-level checks: orphan, self short-circuit, domain, polarity, voltage, current rating
    for (const wire of doc.wires) {
        const fromNode = nodeMap.get(wire.fromNodeId);
        const toNode = nodeMap.get(wire.toNodeId);
        if (!fromNode || !toNode) {
            warnings.push({
                code: 'ORPHAN_WIRE',
                severity: 'error',
                message: `Conducteur ${wire.id} relié à un composant inexistant.`,
                wireId: wire.id,
            });
            continue;
        }

        connectedNodeIds.add(fromNode.id);
        connectedNodeIds.add(toNode.id);
        adjacency.get(fromNode.id)?.add(toNode.id);
        adjacency.get(toNode.id)?.add(fromNode.id);

        const fromDef = getSymbolDefinition(fromNode.symbolType);
        const toDef = getSymbolDefinition(toNode.symbolType);
        const fromPort = fromDef?.ports.find((p) => p.id === wire.fromPortId);
        const toPort = toDef?.ports.find((p) => p.id === wire.toPortId);

        if (!fromPort || !toPort) {
            warnings.push({
                code: 'INCOMPLETE_CONNECTION',
                severity: 'error',
                message: `Connexion incomplète sur ${wire.id} : borne introuvable sur ${fromNode.designation} ou ${toNode.designation}.`,
                wireId: wire.id,
            });
            continue;
        }

        // Self short-circuit check (e.g. PV+ connected to PV- on same node)
        if (
            fromNode.id === toNode.id &&
            ((fromPort.polarity === '+' && toPort.polarity === '-') ||
                (fromPort.polarity === '-' && toPort.polarity === '+'))
        ) {
            warnings.push({
                code: 'SELF_SHORT_CIRCUIT',
                severity: 'error',
                message: `COURT-CIRCUIT DIRECT sur ${fromNode.designation} entre ${fromPort.label} et ${toPort.label}.`,
                wireId: wire.id,
                nodeId: fromNode.id,
            });
        }

        // Domain compatibility check
        const pair = new Set([fromPort.domain, toPort.domain]);
        const isAcMix = pair.has('AC_1P') && pair.has('AC_3P') && pair.size === 2;
        if (fromPort.domain !== toPort.domain && !isAcMix) {
            warnings.push({
                code: 'ELECTRICAL_DOMAIN_MISMATCH',
                severity: 'error',
                message: `Incompatibilité de domaine électrique : ${fromNode.designation}.${fromPort.label} (${fromPort.domain}) relié à ${toNode.designation}.${toPort.label} (${toPort.domain}).`,
                wireId: wire.id,
            });
        }

        // DC polarity inversion check (+ wired to -)
        if (
            fromPort.domain === 'DC' &&
            toPort.domain === 'DC' &&
            fromNode.id !== toNode.id &&
            ((fromPort.polarity === '+' && toPort.polarity === '-') ||
                (fromPort.polarity === '-' && toPort.polarity === '+'))
        ) {
            warnings.push({
                code: 'DC_POLARITY_MISMATCH',
                severity: 'error',
                message: `Inversion de polarité DC : ${fromNode.designation}.${fromPort.label} (${fromPort.polarity}) relié à ${toNode.designation}.${toPort.label} (${toPort.polarity}).`,
                wireId: wire.id,
            });
        }

        // Nominal voltage consistency check (same domain, non-conversion link)
        if (
            fromPort.domain === toPort.domain &&
            fromPort.domain !== 'PE' &&
            fromDef?.role !== 'conversion' &&
            toDef?.role !== 'conversion'
        ) {
            const v1 = parseVoltageV(fromNode);
            const v2 = parseVoltageV(toNode);
            if (v1 !== null && v2 !== null && v1 > 0 && v2 > 0) {
                const diffRatio = Math.abs(v1 - v2) / Math.max(v1, v2);
                if (diffRatio > 0.25 && !(Math.min(v1, v2) === 230 && Math.max(v1, v2) === 400)) {
                    warnings.push({
                        code: 'VOLTAGE_MISMATCH',
                        severity: 'warning',
                        message: `Écart de tension nominale entre ${fromNode.designation} (${v1} V) et ${toNode.designation} (${v2} V).`,
                        wireId: wire.id,
                    });
                }
            }
        }

        // Current vs protection rating check
        if (fromDef?.role === 'protection' && (toDef?.role === 'load' || toDef?.role === 'source')) {
            const protA = parseCurrentA(fromNode);
            const loadA = parseCurrentA(toNode);
            if (protA !== null && loadA !== null && loadA > protA) {
                warnings.push({
                    code: 'CURRENT_RATING_EXCEEDED',
                    severity: 'warning',
                    message: `Courant déclaré sur ${toNode.designation} (${loadA} A) supérieur au calibre de protection ${fromNode.designation} (${protA} A).`,
                    wireId: wire.id,
                });
            }
        } else if (toDef?.role === 'protection' && (fromDef?.role === 'load' || fromDef?.role === 'source')) {
            const protA = parseCurrentA(toNode);
            const loadA = parseCurrentA(fromNode);
            if (protA !== null && loadA !== null && loadA > protA) {
                warnings.push({
                    code: 'CURRENT_RATING_EXCEEDED',
                    severity: 'warning',
                    message: `Courant déclaré sur ${fromNode.designation} (${loadA} A) supérieur au calibre de protection ${toNode.designation} (${protA} A).`,
                    wireId: wire.id,
                });
            }
        }

        // Missing protection checks (direct source/battery/motor connections without intermediate protection)
        if (
            (fromNode.symbolType === 'pv_array' && (toNode.symbolType === 'inverter' || toNode.symbolType === 'mppt')) ||
            (toNode.symbolType === 'pv_array' && (fromNode.symbolType === 'inverter' || fromNode.symbolType === 'mppt'))
        ) {
            warnings.push({
                code: 'MISSING_PV_PROTECTION',
                severity: 'warning',
                message: `Liaison directe PV ↔ ${fromNode.symbolType === 'pv_array' ? toNode.designation : fromNode.designation} sans sectionneur / fusible gPV DC intermédiaire.`,
                wireId: wire.id,
            });
        }
        if (
            (fromNode.symbolType === 'battery' && (toNode.symbolType === 'inverter' || toNode.symbolType === 'mppt')) ||
            (toNode.symbolType === 'battery' && (fromNode.symbolType === 'inverter' || fromNode.symbolType === 'mppt'))
        ) {
            warnings.push({
                code: 'MISSING_BATTERY_PROTECTION',
                severity: 'warning',
                message: `Liaison directe batterie ↔ ${fromNode.symbolType === 'battery' ? toNode.designation : fromNode.designation} sans fusible ou disjoncteur DC batterie.`,
                wireId: wire.id,
            });
        }
    }

    // 3. Unconnected nodes check (skip in pure architectural mode where symbols may be placed on floorplan without schematic wires)
    if (doc.mode !== 'architectural_plan' && doc.nodes.length > 1) {
        for (const n of doc.nodes) {
            if (!connectedNodeIds.has(n.id)) {
                warnings.push({
                    code: 'UNCONNECTED_NODE',
                    severity: 'warning',
                    message: `Composant non raccordé : ${n.designation} (${n.label}) ne possède aucun conducteur.`,
                    nodeId: n.id,
                });
            }
        }
    }

    // 4. Missing global protection hints when PV/motor present without SPD or thermal relay
    const hasPv = doc.nodes.some((n) => n.symbolType === 'pv_array');
    const hasDcSpd = doc.nodes.some((n) => n.symbolType === 'dc_spd');
    if (hasPv && !hasDcSpd && doc.mode !== 'architectural_plan') {
        warnings.push({
            code: 'MISSING_DC_SPD',
            severity: 'warning',
            message: 'Champ PV présent sans parafoudre DC (SPD) sur le schéma (vérifier exigence IEC 62548 / UTE C 15-712).',
        });
    }

    const hasMotor = doc.nodes.some((n) => n.symbolType === 'motor_3p' || n.symbolType === 'motor_1p');
    const hasThermalOrBreaker = doc.nodes.some((n) => n.symbolType === 'thermal_relay' || n.symbolType === 'breaker');
    if (hasMotor && !hasThermalOrBreaker) {
        warnings.push({
            code: 'MISSING_MOTOR_PROTECTION',
            severity: 'warning',
            message: 'Moteur présent sur le schéma sans relais thermique (RT) ni disjoncteur moteur associé.',
        });
    }

    // 5. Cross-check against building's latest calculation runs (when available)
    if (studyContext) {
        if (studyContext.installedPvKwp && studyContext.installedPvKwp > 0) {
            const pvNodes = doc.nodes.filter((n) => n.symbolType === 'pv_array');
            const totalSchematicPvKw = pvNodes.reduce((sum, n) => sum + (parsePowerKw(n) ?? 0), 0);
            if (pvNodes.length > 0 && totalSchematicPvKw > 0) {
                const diffPct = Math.abs(totalSchematicPvKw - studyContext.installedPvKwp) / studyContext.installedPvKwp;
                if (diffPct > 0.12) {
                    warnings.push({
                        code: 'STUDY_PV_MISMATCH',
                        severity: 'warning',
                        message: `Incohérence calculs ↔ schéma : champ PV schéma (${totalSchematicPvKw.toFixed(2)} kWc) différent du dimensionnement PV (${studyContext.installedPvKwp.toFixed(2)} kWc).`,
                    });
                }
            }
        }

        if (studyContext.batteryBusVoltageV && studyContext.batteryBusVoltageV > 0) {
            const batNode = doc.nodes.find((n) => n.symbolType === 'battery');
            const batV = batNode ? parseVoltageV(batNode) : null;
            if (batNode && batV !== null && Math.abs(batV - studyContext.batteryBusVoltageV) > 4) {
                warnings.push({
                    code: 'STUDY_BATTERY_VOLTAGE_MISMATCH',
                    severity: 'warning',
                    message: `Incohérence calculs ↔ schéma : tension batterie schéma (${batV} V) différente du calcul batteries (${studyContext.batteryBusVoltageV} V).`,
                    nodeId: batNode.id,
                });
            }
        }
    }

    return warnings;
}
