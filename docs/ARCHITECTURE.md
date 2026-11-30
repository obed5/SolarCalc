# SolarCalc — Architecture Logicielle

## 1. Principes Architecturaux

SolarCalc applique une **architecture modulaire par domaines (Modular Monolith)** dans Laravel 13, avec une **isolation stricte du moteur de calcul** :

1. **Indépendance du moteur de calcul** :
   - Toutes les classes de calcul résident sous `app/Engine/` (PHP pur, strictement typé `declare(strict_types=1)`).
   - **Aucune dépendance** envers `Illuminate\Http`, Eloquent, la session, les contrôleurs ou React.
   - Entrées : **DTO immuables** (`readonly class`).
   - Sorties : **Result DTO immuables** contenant `outputs`, `assumptions`, `warnings`, `errors`, `missingData`, `units`, `engineVersion`.
   - Chaque moteur est 100 % testable en unitaire pur sans base de données ni démarrage du framework.
2. **Séparation des 11 domaines métier** sous `app/Domains/` :
   - Chaque domaine regroupe ses `Models`, `DTOs`, `Services`, `Actions`, `Policies`, `Requests`, `Controllers`, `Resources`.
3. **Transactions & Intégrité** :
   - Toute mutation créant ou mettant à jour une étude, un snapshot de calcul, un schéma versionné ou un devis s'exécute dans `DB::transaction(...)`.
   - Toutes les validations sont appliquées côté serveur via `FormRequest` et règles métier dans les Services.
4. **Frontend React 19 + Inertia 3 + TypeScript** :
   - Le frontend ne recalcule **jamais** les résultats officiels en lieu et place du backend (sauf prévisualisations ergonomiques clairement signalées, jamais persistées comme résultats de calcul).
   - L'éditeur électrique est isolé dans `resources/js/modules/electrical-editor/` avec son propre noyau pur (`core/`) testable avec Vitest.

---

## 2. Vue d'Ensemble en Couches

```mermaid
flowchart TB
    subgraph Client["Frontend (React 19 · TypeScript · Tailwind 4 · Inertia 3)"]
        UI["Pages & Composants UI\n(Dashboard, Projets, Bilans, Devis, Admin)"]
        Charts["Graphiques Recharts\n(Profils 24h, Simulation 8760h)"]
        Editor["Module Indépendant\nelectrical-editor (SVG / Netlist / DXF)"]
    end

    subgraph HTTP["Couche HTTP Laravel 13"]
        Middleware["Auth (Fortify) · RBAC · OrgScope · RateLimit"]
        Requests["FormRequests (Validation stricte)"]
        Controllers["Thin Controllers (Inertia / Exports)"]
    end

    subgraph Domains["11 Domaines Métier (app/Domains/)"]
        D1["Projects & Buildings"]
        D2["EquipmentCatalog"]
        D3["EnergyConsumption"]
        D4["SolarSizing & Compatibility"]
        D5["ElectricalCalculations"]
        D6["ElectricalDesign"]
        D7["Simulation"]
        D8["Quotations & Reports"]
    end

    subgraph Engine["Moteur de Calcul Pur (app/Engine/) — Zéro dépendance HTTP/ORM/UI"]
        E1["EnergyBalanceEngine"]
        E2["PvSizingEngine & BatterySizingEngine"]
        E3["InverterCompatibilityEngine"]
        E4["HourlySimulationEngine"]
        E5["ElectricalCalculationEngine"]
        E6["StandardsRegistry (IEC)"]
    end

    subgraph Infra["Persistance & Services Infrastructure"]
        MySQL[("MySQL 8.4 InnoDB\nMigrations · Index · Snapshots")]
        PDF["PdfRenderer (Dompdf 3)"]
        Storage["Stockage Fiches Techniques / Exports / Backups"]
    end

    UI --> Middleware
    Charts --> Middleware
    Editor --> Middleware
    Middleware --> Requests --> Controllers --> Domains
    Domains --> Engine
    Domains --> MySQL
    D8 --> PDF
    Domains --> Storage
```

---

## 3. Organisation des Dossiers Backend

```text
app/
├── Engine/                              # Moteur de calcul pur (PHP 8.3 strict, 0 dépendance Laravel HTTP/Eloquent)
│   ├── Contracts/
│   │   ├── CalculationEngineInterface.php
│   │   └── EngineResult.php
│   ├── Support/
│   │   ├── EngineVersion.php            # Constante version sémantique ex: "1.0.0"
│   │   ├── Issue.php                    # error | warning | assumption | missing_data
│   │   ├── IssueCollection.php
│   │   ├── UnitConverter.php
│   │   └── NormProfileData.php          # DTO des paramètres IEC actifs
│   ├── Energy/
│   │   ├── EnergyBalanceEngine.php
│   │   └── DTO/ (ApplianceInput, EnergyBalanceInput, EnergyBalanceResult)
│   ├── Solar/
│   │   ├── PvSizingEngine.php
│   │   ├── BatterySizingEngine.php
│   │   ├── InverterSizingEngine.php
│   │   └── DTO/ (...)
│   ├── Compatibility/
│   │   ├── SystemCompatibilityEngine.php
│   │   └── DTO/ (...)
│   ├── Simulation/
│   │   ├── HourlySimulationEngine.php
│   │   └── DTO/ (...)
│   └── Electrical/
│       ├── CircuitCurrentCalculator.php
│       ├── CableSizingCalculator.php
│       ├── VoltageDropCalculator.php
│       ├── ProtectionCoordinationCalculator.php
│       ├── ShortCircuitCalculator.php
│       ├── EarthingCalculator.php
│       ├── PhaseBalancingCalculator.php
│       ├── ElectricalCalculationEngine.php
│       └── DTO/ (...)
│
├── Domains/
│   ├── Administration/                  # Organisations, Users, Roles, NormProfiles, Settings, ActivityLogs, Backups
│   ├── Projects/                        # Clients, Projects, SiteWeatherData
│   ├── Buildings/                       # Buildings, ElectricalSystems
│   ├── EquipmentCatalog/                # EquipmentItems, Categories, SpecValidators, DatasheetStorage
│   ├── EnergyConsumption/               # LoadProfiles, Appliances, EnergyStudies
│   ├── SolarSizing/                     # PvStudies, BatteryStudies, InverterStudies
│   ├── Compatibility/                   # CompatibilityChecks, StringConfigurations
│   ├── Simulation/                      # SimulationRuns, HourlySeries
│   ├── ElectricalDesign/                # Diagrams, DiagramVersions, FloorPlans, NetlistValidator, DxfExporter
│   ├── ElectricalCalculations/          # ElectricalCircuits, DistributionBoards, CalculationNotes
│   ├── Quotations/                      # Quotations, QuotationItems, CurrencyRates
│   └── Reports/                         # ReportRequests, PdfRenderer, ReportComposer
```

---

## 4. Organisation du Frontend (`resources/js/`)

```text
resources/js/
├── app.tsx                              # Bootstrap Inertia 3 + React 19
├── types/                               # Contrats TypeScript générés/alignés avec DTO Laravel
├── layouts/                             # AppLayout, AuthLayout, ProjectWorkspaceLayout
├── components/
│   ├── ui/                              # Design system interne (Button, Card, Modal, DataTable, Badge, Tabs...)
│   ├── domain/                          # IssuePanel (erreurs/avertissements/hypothèses/manquants), UnitInput, DemoBadge
│   └── charts/                          # LoadProfileChart, SimulationSocChart, EnergyFlowChart
├── pages/
│   ├── Dashboard/
│   ├── Clients/
│   ├── Projects/
│   ├── Buildings/
│   ├── Energy/
│   ├── Solar/
│   ├── Compatibility/
│   ├── Simulation/
│   ├── ElectricalCalc/
│   ├── ElectricalEditor/
│   ├── Catalog/
│   ├── Quotations/
│   ├── Reports/
│   └── Admin/
└── modules/
    └── electrical-editor/               # Module graphique indépendant (Phase 5)
        ├── core/                        # Modèle documentaire, géométrie, snap, routing, netlist, undo/redo
        ├── symbols/                     # Bibliothèque SVG IEC (PV, AC, DC, commande, moteurs, transfo, archi)
        ├── exporters/                   # Export SVG, DXF, payload PDF
        ├── components/                  # Canvas SVG, Toolbar, SymbolPalette, LayerPanel, PropertiesInspector
        └── __tests__/                   # Tests unitaires Vitest
```

---

## 5. Flux d'Exécution d'un Calcul & Traçabilité

```mermaid
sequenceDiagram
    actor Engineer as Ingénieur
    participant UI as React / Inertia 3
    participant Ctrl as StudyController
    participant Svc as Domain Service
    participant Eng as app/Engine (Pur)
    participant DB as MySQL 8.4

    Engineer->>UI: Modifie paramètres & lance calcul
    UI->>Ctrl: POST /buildings/{id}/studies/...
    Ctrl->>Ctrl: FormRequest validation + Policy (Org + Role)
    Ctrl->>Svc: executeStudy(building, inputDTO, user)
    Svc->>DB: Charge équipements sourcés + NormProfile actif
    Svc->>Eng: calculate(ImmutableInputDTO, NormProfileData)
    Eng-->>Svc: EngineResult (outputs, assumptions, warnings, errors, missingData, engineVersion)
    Svc->>DB: Transaction: crée StudyVersion / CalculationRun immuable + ActivityLog
    DB-->>Svc: Commit OK
    Svc-->>Ctrl: StudyResultResource
    Ctrl-->>UI: Retour Inertia avec résultats, issues et version
```

---

## 6. Isolation Multi-Tenant & Sécurité

- **Clé d'isolation** : chaque agrégat racine (`clients`, `projects`, `equipment_items` privés, `quotations`, `activity_logs`, `norm_profiles` personnalisés) porte un `organization_id`.
- **Global Scope & Policies** :
  - Middleware `EnsureOrganizationContext` vérifie que l'utilisateur authentifié est rattaché à une organisation active.
  - Les `Policies` Laravel vérifient systématiquement : `(1) même organization_id` (sauf `super_admin` en contexte admin) ET `(2) permission RBAC requise`.
  - Protection anti-IDOR sur toutes les routes imbriquées (`/projects/{project}/buildings/{building}/...` vérifie que `building.project_id === project.id` et `project.organization_id === user.organization_id`).
- **Sécurité web** : protection CSRF native Inertia/Laravel, échappement React par défaut + sanitisation SVG lors d'import/export, validation stricte MIME/taille sur les fiches techniques PDF, hachage Argon2id/Bcrypt, rate limiting sur auth et génération PDF/exports lourds.
