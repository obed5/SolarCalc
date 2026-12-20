import React from "react";
import { Head, Link, useForm } from "@inertiajs/react";
import {
    AlertBanner,
    Button,
    Card,
    InputField,
} from "@/components/ui/Primitives";

export default function ForgotPassword({ status }: { status?: string }) {
    const { data, setData, post, processing, errors } = useForm({ email: "" });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post("/forgot-password");
    };

    return (
        <>
            <Head title="Mot de passe oublié" />
            <div className="bg-tech-grid flex min-h-screen items-center justify-center p-6">
                <Card accentTop className="w-full max-w-md p-8">
                    <h1 className="font-heading text-lg font-bold text-text">
                        Réinitialiser le mot de passe
                    </h1>
                    <p className="mt-1 text-xs text-muted">
                        Indiquez votre adresse e-mail pour recevoir un lien de
                        réinitialisation.
                    </p>
                    {status && (
                        <AlertBanner tone="success" className="mt-4">
                            {status}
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
                        <Button
                            type="submit"
                            loading={processing}
                            className="w-full"
                        >
                            Envoyer le lien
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
