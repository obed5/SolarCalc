<?php

declare(strict_types=1);

namespace App\Domains\Administration\Support;

final class RolePermissions
{
    public const ROLE_SUPER_ADMIN = 'super_admin';
    public const ROLE_ADMIN = 'admin';
    public const ROLE_ENGINEER = 'engineer';
    public const ROLE_TECHNICIAN = 'technician';
    public const ROLE_VIEWER = 'viewer';

    /** @return array<int, string> */
    public static function allRoles(): array
    {
        return [
            self::ROLE_SUPER_ADMIN,
            self::ROLE_ADMIN,
            self::ROLE_ENGINEER,
            self::ROLE_TECHNICIAN,
            self::ROLE_VIEWER,
        ];
    }

    /** @return array<string, string> */
    public static function roleLabels(): array
    {
        return [
            self::ROLE_SUPER_ADMIN => 'Super Administrateur',
            self::ROLE_ADMIN => 'Administrateur',
            self::ROLE_ENGINEER => 'Ingénieur',
            self::ROLE_TECHNICIAN => 'Technicien',
            self::ROLE_VIEWER => 'Lecteur',
        ];
    }

    /** @return array<int, string> */
    public static function allPermissions(): array
    {
        return [
            'organizations.manage',
            'backups.manage',
            'users.view',
            'users.manage',
            'settings.manage',
            'norms.manage',
            'activity_logs.view',

            'clients.view',
            'clients.create',
            'clients.update',
            'clients.delete',

            'projects.view',
            'projects.create',
            'projects.update',
            'projects.delete',

            'buildings.view',
            'buildings.create',
            'buildings.update',
            'buildings.delete',

            'catalog.view',
            'catalog.manage',

            'studies.view',
            'studies.run',

            'diagrams.view',
            'diagrams.edit',

            'quotations.view',
            'quotations.manage',

            'reports.view',
            'reports.export',
        ];
    }

    /** @return array<string, array<int, string>> */
    public static function matrix(): array
    {
        return [
            self::ROLE_SUPER_ADMIN => self::allPermissions(),
            self::ROLE_ADMIN => [
                'users.view',
                'users.manage',
                'settings.manage',
                'norms.manage',
                'activity_logs.view',
                'clients.view',
                'clients.create',
                'clients.update',
                'clients.delete',
                'projects.view',
                'projects.create',
                'projects.update',
                'projects.delete',
                'buildings.view',
                'buildings.create',
                'buildings.update',
                'buildings.delete',
                'catalog.view',
                'catalog.manage',
                'studies.view',
                'studies.run',
                'diagrams.view',
                'diagrams.edit',
                'quotations.view',
                'quotations.manage',
                'reports.view',
                'reports.export',
            ],
            self::ROLE_ENGINEER => [
                'activity_logs.view',
                'clients.view',
                'clients.create',
                'clients.update',
                'projects.view',
                'projects.create',
                'projects.update',
                'projects.delete',
                'buildings.view',
                'buildings.create',
                'buildings.update',
                'buildings.delete',
                'catalog.view',
                'catalog.manage',
                'studies.view',
                'studies.run',
                'diagrams.view',
                'diagrams.edit',
                'quotations.view',
                'quotations.manage',
                'reports.view',
                'reports.export',
            ],
            self::ROLE_TECHNICIAN => [
                'clients.view',
                'projects.view',
                'buildings.view',
                'buildings.create',
                'buildings.update',
                'catalog.view',
                'studies.view',
                'studies.run',
                'diagrams.view',
                'diagrams.edit',
                'quotations.view',
                'reports.view',
                'reports.export',
            ],
            self::ROLE_VIEWER => [
                'clients.view',
                'projects.view',
                'buildings.view',
                'catalog.view',
                'studies.view',
                'diagrams.view',
                'quotations.view',
                'reports.view',
                'reports.export',
            ],
        ];
    }
}
