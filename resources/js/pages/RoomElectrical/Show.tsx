import React from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, Calculator, Plug, Plus, Trash2 } from '@/components/ui/icons';
import AppLayout from '@/layouts/AppLayout';
import IssuePanel from '@/components/domain/IssuePanel';
import { ProjectContextBar } from '@/components/domain/ProjectContextBar';
import { Button, Card, CheckboxField, EmptyState, InputField, KpiCard, SelectField } from '@/components/ui/Primitives';
import { formatMoney, formatNumber } from '@/lib/format';
import { toFields, type CatalogRow } from '@/lib/lowVoltage';
import { categoriesFor, changeRoom, compatibility, newRoom, type LoadRow, type MaterialSpec, type RoomRow, type RoomRule } from '@/lib/rooms';
import type { Building, CalculationRun, Project, SharedPageProps } from '@/types';
import { hasPermission, routeUrl } from '@/lib/ziggy';

interface PageProps {
    project: Project;
    building: Building;
    run: CalculationRun | null;
    roomTypes: Record<string, RoomRule>;
    loadKinds: Record<string, string>;
    defaultAmbientTempC: number;
    catalog: CatalogRow[];
}

type RoomForm = {
    rooms: RoomRow[];
    loads: LoadRow[];
    socket_circuit: string;
    light_point_w: string;
    rcd_policy: string;
    breaker_poles: string;
    wiring: string;
    surge_protection: boolean;
    row_modules: string;
    reserve_pct: string;
    socket_diversity_pct: string;
    load_diversity_pct: string;
    ambient_temp_c: string;
    grouped_circuits: string;
    meters_per_point: string;
    cable_slack_pct: string;
    equipment_ids: Record<string, string>;
};

interface Circuit {
    code: string;
    label: string;
    points: number;
    breaker_a: number;
    breaker_curve: string;
    section_mm2: number | null;
    voltage_drop_pct: number | null;
    rcd: string;
    rcd_type: string;
    phase: string;
    cable_m: number;
}

interface Device {
    kind: 'main' | 'spd' | 'rcd' | 'breaker';
    label: string;
    modules: number;
}

interface Board {
    rows: number;
    row_modules: number;
    used_modules: number;
    free_modules: number;
    layout: Device[][];
}

interface BomRow {
    key: string;
    label: string;
    quantity: number;
    unit: string;
    /** Tableau vide quand rien n'est attendu (sérialisation PHP). */
    spec: MaterialSpec | [];
    equipment_item_id: number | null;
}

const number = { type: 'number', min: 0, step: 'any' };
const integer = { type: 'number', min: 0, step: 1 };

export default function RoomElectricalShow(props: PageProps) {
    const { project, building, run } = props;
    return (
        <AppLayout
            title="Électricité par pièce"
            subtitle={`${project.reference} — ${project.name} · ${building.code}`}
            actions={
                <Link href={routeUrl('projects.buildings.show', [project.id, building.id])}>
                    <Button variant="secondary" size="sm" tabIndex={-1}>
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Bâtiment
                    </Button>
                </Link>
            }
        >
            <Head title={`Électricité par pièce — ${building.code}`} />
            <ProjectContextBar project={project} building={building} activeStep="rooms" />
            <Study key={run?.id ?? 'new'} {...props} />
        </AppLayout>
    );
}

function Study({ project, building, run, roomTypes, loadKinds, defaultAmbientTempC, catalog }: PageProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const canRun = hasPermission(auth.user?.permissions, 'studies.run');
    const defaults: RoomForm = {
        rooms: [newRoom('living', roomTypes.living), newRoom('kitchen', roomTypes.kitchen), newRoom('bedroom', roomTypes.bedroom), newRoom('bathroom', roomTypes.bathroom)],
        loads: [],
        socket_circuit: '20',
        light_point_w: '15',
        rcd_policy: 'mixed',
        breaker_poles: '1pn',
        wiring: 'wires',
        surge_protection: true,
        row_modules: '13',
        reserve_pct: '20',
        socket_diversity_pct: '20',
        load_diversity_pct: '70',
        ambient_temp_c: String(defaultAmbientTempC),
        grouped_circuits: '1',
        meters_per_point: '4',
        cable_slack_pct: '10',
        equipment_ids: {},
    };
    const form = useForm<RoomForm>(
        run
            ? {
                  ...defaults,
                  ...toFields<Partial<RoomForm>>(run.inputs_json),
                  // PHP envoie un tableau vide quand rien n'est choisi.
                  equipment_ids: toFields<Record<string, string>>({ ...((run.inputs_json.equipment_ids as object) ?? {}) }),
              }
            : defaults,
    );
    const { data } = form;
    const errors = form.errors as Record<string, string>;
    const threePhase = building.phase_type === 'three_phase';
    const set = (patch: Partial<RoomForm>) => form.setData({ ...data, ...patch });
    const setRoom = (i: number, room: RoomRow) => set({ rooms: data.rooms.map((r, k) => (k === i ? room : r)) });
    const setLoad = (i: number, patch: Partial<LoadRow>) => set({ loads: data.loads.map((l, k) => (k === i ? { ...l, ...patch } : l)) });
    const field = (key: keyof RoomForm) => ({
        value: data[key] as string,
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => set({ [key]: e.target.value } as Partial<RoomForm>),
        error: errors[key],
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(routeUrl('projects.buildings.rooms.run', { project: project.id, building: building.id }), {
            preserveScroll: true,
            // Les réglages peuvent être repliés : on montre le premier champ refusé.
            onError: () =>
                window.setTimeout(() => {
                    const bad = document.querySelector<HTMLElement>('[aria-invalid="true"]');
                    bad?.closest('details')?.setAttribute('open', '');
                    bad?.focus();
                }, 50),
        });
    };

    const remove = (label: string, onClick: () => void) => (
        <Button type="button" variant="ghost" size="sm" onClick={onClick} aria-label={`Retirer ${label}`} className="text-danger hover:bg-danger-soft hover:text-danger">
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
    );

    return (
        <form onSubmit={submit} className="mt-5 space-y-5" noValidate>
            <Section
                title="Pièces"
                hint="Les quantités proposées suivent les repères de la norme française pour un logement. Modifiez-les librement ; pour un bureau ou un magasin, elles sont à saisir."
                action={
                    <Button type="button" variant="secondary" size="sm" onClick={() => set({ rooms: [...data.rooms, newRoom('bedroom', roomTypes.bedroom)] })}>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ajouter une pièce
                    </Button>
                }
            >
                {errors.rooms && <p className="mb-3 text-xs text-danger">{errors.rooms}</p>}
                <div className="space-y-3">
                    {data.rooms.map((r, i) => {
                        const input = (key: keyof RoomRow) => ({
                            value: r[key],
                            onChange: (e: React.ChangeEvent<HTMLInputElement>) => setRoom(i, { ...r, [key]: e.target.value }),
                            error: errors[`rooms.${i}.${key}`],
                            required: true,
                        });
                        return (
                            <Row key={i} title={r.name || `Pièce ${i + 1}`} action={data.rooms.length > 1 && remove(r.name || `la pièce ${i + 1}`, () => set({ rooms: data.rooms.filter((_, k) => k !== i) }))}>
                                <SelectField label="Type" value={r.type} error={errors[`rooms.${i}.type`]} onChange={(e) => setRoom(i, changeRoom(r, { type: e.target.value }, roomTypes))}>
                                    {Object.entries(roomTypes).map(([key, t]) => (
                                        <option key={key} value={key}>{t.label}</option>
                                    ))}
                                </SelectField>
                                <InputField label="Nom" {...input('name')} />
                                <InputField label="Surface" unit="m²" {...number} {...input('area_m2')} onChange={(e) => setRoom(i, changeRoom(r, { area_m2: e.target.value }, roomTypes))} />
                                <InputField label="Pièces identiques" {...integer} min={1} {...input('quantity')} />
                                <InputField label="Distance au tableau" unit="m" {...number} {...input('distance_m')} />
                                <InputField label="Prises" {...integer} {...input('sockets')} />
                                <InputField label="Points lumineux" {...integer} {...input('lights')} />
                                <div className="grid grid-cols-2 gap-2">
                                    <InputField label="Interrupteurs" {...integer} {...input('switches')} />
                                    <InputField label="Prises RJ45" {...integer} {...input('data_outlets')} />
                                </div>
                            </Row>
                        );
                    })}
                </div>
            </Section>

            <Section
                title="Appareils sur circuit dédié"
                hint="Plaque, four, lave-linge, chauffe-eau, climatiseur, pompe… Chacun reçoit son propre disjoncteur. La puissance est sur la plaque de l'appareil."
                action={
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => set({ loads: [...data.loads, { name: loadKinds.air_conditioner, kind: 'air_conditioner', quantity: '1', power_w: '', distance_m: '10', three_phase: false }] })}
                    >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ajouter un appareil
                    </Button>
                }
            >
                {data.loads.length === 0 && <p className="text-sm text-muted">Aucun appareil dédié.</p>}
                <div className="space-y-3">
                    {data.loads.map((l, i) => {
                        const input = (key: 'name' | 'quantity' | 'power_w' | 'distance_m') => ({
                            value: l[key],
                            onChange: (e: React.ChangeEvent<HTMLInputElement>) => setLoad(i, { [key]: e.target.value }),
                            error: errors[`loads.${i}.${key}`],
                            required: true,
                        });
                        return (
                            <Row key={i} title={l.name || `Appareil ${i + 1}`} action={remove(l.name || `l'appareil ${i + 1}`, () => set({ loads: data.loads.filter((_, k) => k !== i) }))}>
                                <SelectField
                                    label="Appareil"
                                    value={l.kind}
                                    error={errors[`loads.${i}.kind`]}
                                    onChange={(e) => setLoad(i, { kind: e.target.value, ...(l.name === loadKinds[l.kind] ? { name: loadKinds[e.target.value] } : {}) })}
                                >
                                    {Object.entries(loadKinds).map(([key, label]) => (
                                        <option key={key} value={key}>{label}</option>
                                    ))}
                                </SelectField>
                                <InputField label="Nom" {...input('name')} />
                                <InputField label="Nombre" {...integer} min={1} {...input('quantity')} />
                                <InputField label="Puissance absorbée" unit="W" {...number} {...input('power_w')} />
                                <InputField label="Distance au tableau" unit="m" {...number} {...input('distance_m')} />
                                {(threePhase || l.three_phase) && (
                                    <CheckboxField label="Appareil triphasé" checked={l.three_phase} onChange={(e) => setLoad(i, { three_phase: e.target.checked })} className="self-end pb-2" />
                                )}
                            </Row>
                        );
                    })}
                </div>
            </Section>

            <Card className="p-5">
                <details>
                    <summary className="cursor-pointer font-heading text-base font-bold text-text">Réglages du calcul</summary>
                    <p className="mt-1 mb-4 text-xs text-muted">Les valeurs de départ conviennent à un logement courant. À revoir avec un électricien pour un cas particulier.</p>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <SelectField label="Circuits de prises" {...field('socket_circuit')}>
                            <option value="20">2,5 mm², 20 A, 12 prises max</option>
                            <option value="16">1,5 mm², 16 A, 8 prises max</option>
                        </SelectField>
                        <SelectField label="Différentiels 30 mA" {...field('rcd_policy')}>
                            <option value="mixed">Type A si nécessaire, sinon AC</option>
                            <option value="all_a">Tous de type A</option>
                        </SelectField>
                        <SelectField label="Disjoncteurs" {...field('breaker_poles')}>
                            <option value="1pn">1P+N (coupe phase et neutre)</option>
                            <option value="1p">1P (coupe la phase seule)</option>
                            <option value="2p">2P (2 modules)</option>
                        </SelectField>
                        <SelectField label="Conducteurs" {...field('wiring')}>
                            <option value="wires">Fils séparés sous tube</option>
                            <option value="cable">Câble 3G ou 5G</option>
                        </SelectField>
                        <SelectField label="Largeur du coffret" {...field('row_modules')}>
                            {['12', '13', '18', '24'].map((m) => (
                                <option key={m} value={m}>{m} modules par rangée</option>
                            ))}
                        </SelectField>
                        <InputField label="Place libre au tableau" unit="%" {...number} {...field('reserve_pct')} />
                        <InputField label="Puissance par point lumineux" unit="W" {...number} {...field('light_point_w')} />
                        <InputField label="Prises utilisées en même temps" unit="%" {...number} {...field('socket_diversity_pct')} />
                        <InputField label="Appareils dédiés en même temps" unit="%" {...number} {...field('load_diversity_pct')} />
                        <InputField label="Température ambiante" unit="°C" type="number" step="any" {...field('ambient_temp_c')} />
                        <InputField label="Circuits dans un même tube" hint="Plusieurs circuits serrés chauffent davantage" {...integer} min={1} {...field('grouped_circuits')} />
                        <InputField label="Câble entre deux points" unit="m" {...number} {...field('meters_per_point')} />
                        <InputField label="Chutes de câble" unit="%" {...number} {...field('cable_slack_pct')} />
                        <CheckboxField label="Prévoir un parafoudre" checked={data.surge_protection} onChange={(e) => set({ surge_protection: e.target.checked })} />
                    </div>
                </details>
            </Card>

            {canRun && (
                <div className="flex flex-wrap items-center gap-3">
                    <Button type="submit" loading={form.processing}>
                        <Calculator className="h-4 w-4" aria-hidden="true" /> Calculer
                    </Button>
                    {form.hasErrors && <span className="text-xs text-danger" role="alert">Des champs sont à compléter ou à corriger.</span>}
                    {run && form.isDirty && !form.hasErrors && (
                        <span className="text-xs text-muted">Modifications non calculées : les résultats ci-dessous sont ceux du dernier calcul.</span>
                    )}
                </div>
            )}

            {run ? (
                <Results
                    run={run}
                    catalog={catalog}
                    threePhase={threePhase}
                    canRun={canRun}
                    ids={data.equipment_ids}
                    errors={errors}
                    onPick={(key, id) => set({ equipment_ids: { ...data.equipment_ids, [key]: id } })}
                />
            ) : (
                <EmptyState icon={Plug} title="Pas encore de résultat" description="Renseignez les surfaces puis cliquez sur « Calculer »." />
            )}
        </form>
    );
}

function Results({
    run,
    catalog,
    threePhase,
    canRun,
    ids,
    errors,
    onPick,
}: {
    run: CalculationRun;
    catalog: CatalogRow[];
    threePhase: boolean;
    canRun: boolean;
    ids: Record<string, string>;
    errors: Record<string, string>;
    onPick: (key: string, id: string) => void;
}) {
    const o = run.outputs_json;
    const circuits = (o.circuits as Circuit[] | undefined) ?? [];
    if (circuits.length === 0) return <IssuePanel run={run} />;
    const board = o.board as Board;
    const bom = o.bom as BomRow[];
    const main = o.main_breaker_a as number | null;

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard label="Circuits" value={circuits.length} sublabel={`${o.socket_count} prises, ${o.light_count} points lumineux`} />
                <KpiCard label="Puissance appelée" value={formatNumber(o.demand_power_kw as number, 2)} unit="kW" sublabel="estimation, simultanéité comprise" />
                <KpiCard label="Disjoncteur général" value={main ?? '—'} unit="A" sublabel={`${formatNumber(o.main_current_a as number, 1)} A${threePhase ? ' sur la phase la plus chargée' : ' calculés'}`} />
                <KpiCard label="Coffret" value={`${board.rows} × ${board.row_modules}`} sublabel={`${board.used_modules} modules occupés, ${board.free_modules} libres`} />
            </div>

            <Card className="p-5">
                <h2 className="font-heading text-sm font-bold text-text">Tableau électrique</h2>
                <p className="mb-3 text-xs text-muted">Chaque différentiel protège les disjoncteurs qui le suivent. Disposition indicative.</p>
                <div className="overflow-x-auto pb-1" tabIndex={0} role="group" aria-label="Disposition du tableau, défilement horizontal">
                    <div className="space-y-2" style={{ minWidth: board.row_modules * 46 }}>
                        {board.layout.map((row, i) => {
                            const used = row.reduce((sum, d) => sum + d.modules, 0);
                            return (
                                <div key={i} className="grid gap-0.5 rounded border border-border bg-bg p-1.5" style={{ gridTemplateColumns: `repeat(${board.row_modules}, minmax(0, 1fr))` }}>
                                    {row.map((d, k) => (
                                        <div
                                            key={k}
                                            style={{ gridColumn: `span ${d.modules}` }}
                                            className={`flex min-h-16 items-center justify-center rounded-sm border px-0.5 text-center font-mono text-[10px] leading-tight font-semibold ${
                                                d.kind === 'breaker'
                                                    ? 'border-border-strong bg-surface text-text'
                                                    : d.kind === 'rcd'
                                                      ? 'border-primary bg-primary-soft text-primary'
                                                      : 'border-border-strong bg-surface-raised text-text'
                                            }`}
                                        >
                                            {d.label}
                                        </div>
                                    ))}
                                    {used < board.row_modules && (
                                        <div
                                            style={{ gridColumn: `span ${board.row_modules - used}` }}
                                            className="flex min-h-16 items-center justify-center rounded-sm border border-dashed border-border text-[10px] text-muted"
                                        >
                                            {board.row_modules - used} libre{board.row_modules - used > 1 ? 's' : ''}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </Card>

            <TableCard title="Circuits" hint="Section calculée pour la température, le groupement et la chute de tension.">
                <thead className="bg-surface-raised text-left text-xs font-semibold text-muted uppercase">
                    <tr>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Circuit</th>
                        <th className="px-4 py-2.5 text-right">Points</th>
                        <th className="px-4 py-2.5">Disjoncteur</th>
                        <th className="px-4 py-2.5 text-right">Section</th>
                        <th className="px-4 py-2.5 text-right">ΔU</th>
                        <th className="px-4 py-2.5">Différentiel</th>
                        {threePhase && <th className="px-4 py-2.5">Phase</th>}
                        <th className="px-4 py-2.5 text-right">Câble</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                    {circuits.map((c) => (
                        <tr key={c.code}>
                            <td className="px-4 py-2.5 font-mono font-semibold text-text">{c.code}</td>
                            <td className="min-w-48 px-4 py-2.5 text-text">{c.label}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">{c.points}</td>
                            <td className="px-4 py-2.5 whitespace-nowrap">{c.breaker_a} A, courbe {c.breaker_curve}</td>
                            <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap tabular-nums">{c.section_mm2 === null ? '—' : `${formatNumber(c.section_mm2, c.section_mm2 % 1 ? 1 : 0)} mm²`}</td>
                            <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap tabular-nums">{c.voltage_drop_pct === null ? '—' : `${formatNumber(c.voltage_drop_pct, 2)} %`}</td>
                            <td className="px-4 py-2.5 whitespace-nowrap">{c.rcd}, type {c.rcd_type}</td>
                            {threePhase && <td className="px-4 py-2.5 whitespace-nowrap">{c.phase === 'L1L2L3' ? 'Triphasé' : c.phase}</td>}
                            <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap tabular-nums">{formatNumber(c.cable_m, 0)} m</td>
                        </tr>
                    ))}
                </tbody>
            </TableCard>

            <TableCard
                title="Matériel à prévoir"
                hint="Repris dans un nouveau devis du projet. Choisissez vos articles puis recalculez ; une ligne sans article arrive à 0 USD, à chiffrer."
            >
                <thead className="bg-surface-raised text-left text-xs font-semibold text-muted uppercase">
                    <tr>
                        <th className="px-4 py-2.5">Matériel</th>
                        <th className="px-4 py-2.5">Article du catalogue</th>
                        <th className="px-4 py-2.5 text-right">Quantité</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                    {bom.map((row) => {
                        const items = catalog
                            .filter((c) => categoriesFor(row.key).includes(c.category))
                            .map((c) => ({ ...c, fit: compatibility(row.spec ?? [], c) }))
                            .filter((c) => c.fit !== null);
                        const groups = [
                            { label: 'Correspond au calcul', items: items.filter((c) => c.fit === 'match') },
                            { label: Object.keys(row.spec ?? {}).length ? 'Fiche incomplète, à vérifier' : 'Articles du catalogue', items: items.filter((c) => c.fit === 'partial') },
                        ].filter((g) => g.items.length > 0);
                        return (
                            <tr key={row.key}>
                                <td className="min-w-48 px-4 py-2.5 font-medium text-text">{row.label}</td>
                                <td className="min-w-56 px-4 py-2 text-xs">
                                    <select
                                        aria-label={`Article pour ${row.label}`}
                                        disabled={!canRun || items.length === 0}
                                        value={ids[row.key] ?? ''}
                                        onChange={(e) => onPick(row.key, e.target.value)}
                                        className="block min-h-[34px] w-full max-w-sm rounded border border-border-strong bg-surface px-2 text-xs text-text disabled:bg-surface-raised disabled:text-muted"
                                    >
                                        <option value="">{items.length ? 'À choisir' : 'Aucun article adapté au catalogue'}</option>
                                        {groups.map((g) => (
                                            <optgroup key={g.label} label={g.label}>
                                                {g.items.map((c) => (
                                                    <option key={c.id} value={c.id}>
                                                        {c.manufacturer} {c.model}
                                                        {c.unit_price_usd !== null ? ` — ${formatMoney(c.unit_price_usd, 'USD')}` : ''}
                                                    </option>
                                                ))}
                                            </optgroup>
                                        ))}
                                    </select>
                                    {errors[`equipment_ids.${row.key}`] && <p className="mt-1 text-danger">{errors[`equipment_ids.${row.key}`]}</p>}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono whitespace-nowrap text-text tabular-nums">
                                    {formatNumber(row.quantity, 0)} {row.quantity > 1 ? `${row.unit}s` : row.unit}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </TableCard>

            <IssuePanel run={run} />
        </div>
    );
}

function TableCard({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
    return (
        <Card className="overflow-hidden">
            <div className="border-b border-border px-5 py-3.5">
                <h2 className="font-heading text-sm font-bold text-text">{title}</h2>
                <p className="text-xs text-muted">{hint}</p>
            </div>
            <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-border text-sm">{children}</table>
            </div>
        </Card>
    );
}

function Section({ title, hint, action, children }: { title: string; hint: string; action: React.ReactNode; children: React.ReactNode }) {
    return (
        <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h2 className="font-heading text-base font-bold text-text">{title}</h2>
                    <p className="mt-0.5 max-w-2xl text-xs text-muted">{hint}</p>
                </div>
                {action}
            </div>
            {children}
        </Card>
    );
}

function Row({ title, action, children }: { title: string; action: React.ReactNode; children: React.ReactNode }) {
    return (
        <fieldset className="rounded border border-border bg-bg p-4">
            <legend className="sr-only">{title}</legend>
            <div className="mb-2 flex min-h-8 items-center justify-between">
                <span className="font-mono text-xs font-semibold text-muted">{title}</span>
                {action}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
        </fieldset>
    );
}
