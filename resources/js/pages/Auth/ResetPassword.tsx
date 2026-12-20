import React from "react";
import { Head, Link, useForm } from "@inertiajs/react";
import {
    AlertBanner,
    Button,
    Card,
    InputField,
} from "@/components/ui/Primitives";

export default function ResetPassword({
    email,
    token,
}: {
    email: string;
    token: string;
}) {
    const { data, setData, post, processing, errors } = useForm({
        token,
        email,
        password: "",
        password_confirmation: "",
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post("/reset-password");
    };

    return (
        <>
            <Head title="Nouveau mot de passe" />
            <div className="bg-tech-grid flex min-h-screen items-center justify-center p-6">
                <Card accentTop className="w-full max-w-md p-8">
                    <h1 className="font-heading text-lg font-bold text-text">
                        Définir un nouveau mot de passe
                    </h1>
                    {errors.token && (
                        <AlertBanner tone="danger" className="mt-4">
                            {errors.token}
                        </AlertBanner>
                    )}
                    <form onSubmit={submit} className="mt-5 space-y-4">
                        <InputField
                            label="Adresse e-mail"
                            type="email"
                            required
                            value={data.email}
                            onChange={(e) => setData("email", e.target.value)}
                            error={errors.email}
                        />
                        <InputField
                            label="Nouveau mot de passe"
                            type="password"
                            required
                            value={data.password}
                            onChange={(e) =>
                                setData("password", e.target.value)
                            }
                            error={errors.password}
                        />
                        <InputField
                            label="Confirmer le mot de passe"
                            type="password"
                            required
                            value={data.password_confirmation}
                            onChange={(e) =>
                                setData("password_confirmation", e.target.value)
                            }
                            error={errors.password_confirmation}
                        />
                        <Button
                            type="submit"
                            loading={processing}
                            className="w-full"
                        >
                            Valider le nouveau mot de passe
                        </Button>
                    </form>
                    <p className="mt-4 text-center text-xs">
                        <Link
                            href="/login"
                            className="font-medium text-primary hover:underline"
                        >
                            Retour à la connexion
                        </Link>
                    </p>
                </Card>
            </div>
        </>
    );
}
