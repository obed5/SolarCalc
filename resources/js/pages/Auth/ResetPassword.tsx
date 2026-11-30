import React from 'react';
import { Head, useForm } from '@inertiajs/react';
import { Button, Card, InputField } from '@/components/ui/Primitives';

export default function ResetPassword({ email, token }: { email: string; token: string }) {
    const { data, setData, post, processing, errors } = useForm({
        token,
        email: email ?? '',
        password: '',
        password_confirmation: '',
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/reset-password');
    };

    return (
        <>
            <Head title="Nouveau mot de passe" />
            <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6">
                <Card className="w-full max-w-md p-8">
                    <h1 className="text-lg font-bold text-slate-900">Nouveau mot de passe</h1>
                    <form onSubmit={submit} className="mt-5 space-y-4">
                        <InputField
                            label="Adresse e-mail"
                            type="email"
                            required
                            value={data.email}
                            onChange={(e) => setData('email', e.target.value)}
                            error={errors.email}
                        />
                        <InputField
                            label="Nouveau mot de passe"
                            type="password"
                            required
                            value={data.password}
                            onChange={(e) => setData('password', e.target.value)}
                            error={errors.password}
                        />
                        <InputField
                            label="Confirmer"
                            type="password"
                            required
                            value={data.password_confirmation}
                            onChange={(e) => setData('password_confirmation', e.target.value)}
                            error={errors.password_confirmation}
                        />
                        <Button type="submit" disabled={processing} className="w-full">
                            Valider
                        </Button>
                    </form>
                </Card>
            </div>
        </>
    );
}
