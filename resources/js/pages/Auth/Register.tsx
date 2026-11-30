import React from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { Sun } from 'lucide-react';
import { Button, Card, InputField } from '@/components/ui/Primitives';

export default function Register() {
    const { data, setData, post, processing, errors } = useForm({
        organization_name: '',
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/register');
    };

    return (
        <>
            <Head title="Créer une organisation" />
            <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6">
                <Card className="w-full max-w-md p-8">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
                            <Sun className="h-5 w-5" />
                        </div>
                        <div>
                            <h1 className="text-lg font-bold text-slate-900">Créer une organisation</h1>
                            <p className="text-xs text-slate-500">Espace isolé pour votre bureau d&apos;études SolarCalc</p>
                        </div>
                    </div>

                    <form onSubmit={submit} className="mt-6 space-y-4">
                        <InputField
                            label="Nom de l'organisation / bureau d'études"
                            required
                            value={data.organization_name}
                            onChange={(e) => setData('organization_name', e.target.value)}
                            error={errors.organization_name}
                            placeholder="Ex. Helios Énergie Ingénierie"
                        />
                        <InputField
                            label="Nom complet de l'administrateur"
                            required
                            value={data.name}
                            onChange={(e) => setData('name', e.target.value)}
                            error={errors.name}
                        />
                        <InputField
                            label="Adresse e-mail"
                            type="email"
                            required
                            value={data.email}
                            onChange={(e) => setData('email', e.target.value)}
                            error={errors.email}
                        />
                        <InputField
                            label="Mot de passe"
                            type="password"
                            required
                            value={data.password}
                            onChange={(e) => setData('password', e.target.value)}
                            error={errors.password}
                        />
                        <InputField
                            label="Confirmer le mot de passe"
                            type="password"
                            required
                            value={data.password_confirmation}
                            onChange={(e) => setData('password_confirmation', e.target.value)}
                            error={errors.password_confirmation}
                        />

                        <Button type="submit" disabled={processing} size="lg" className="w-full">
                            {processing ? 'Création...' : 'Créer mon espace'}
                        </Button>
                    </form>

                    <p className="mt-5 text-center text-xs text-slate-600">
                        Déjà inscrit ?{' '}
                        <Link href="/login" className="font-semibold text-amber-700 hover:underline">
                            Se connecter
                        </Link>
                    </p>
                </Card>
            </div>
        </>
    );
}
