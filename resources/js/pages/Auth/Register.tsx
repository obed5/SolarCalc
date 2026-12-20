import React from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Head, Link, useForm } from "@inertiajs/react";
import { Button, Card, InputField } from "@/components/ui/Primitives";

export default function Register() {
    const { data, setData, post, processing, errors } = useForm({
        organization_name: "",
        name: "",
        email: "",
        password: "",
        password_confirmation: "",
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        post("/register");
    };

    return (
        <>
            <Head title="Créer une organisation" />
            <div className="bg-tech-grid flex min-h-screen items-center justify-center p-6">
                <Card accentTop className="w-full max-w-md p-8">
                    <div className="mb-5 flex items-center gap-3">
                        <BrandMark size={30} />
                        <div>
                            <h1 className="font-heading text-lg font-bold text-text">
                                Créer un espace SolarCalc
                            </h1>
                            <p className="text-xs text-muted">
                                Espace personnel ou bureau d&apos;études isolé
                            </p>
                        </div>
                    </div>

                    <form onSubmit={submit} className="space-y-4">
                        <InputField
                            label="Nom de l'organisation / bureau d'études"
                            required
                            value={data.organization_name}
                            onChange={(e) =>
                                setData("organization_name", e.target.value)
                            }
                            error={errors.organization_name}
                            placeholder="Atelier Énergie Kinshasa"
                        />
                        <InputField
                            label="Nom complet"
                            required
                            value={data.name}
                            onChange={(e) => setData("name", e.target.value)}
                            error={errors.name}
                        />
                        <InputField
                            label="Adresse e-mail"
                            type="email"
                            required
                            value={data.email}
                            onChange={(e) => setData("email", e.target.value)}
                            error={errors.email}
                        />
                        <InputField
                            label="Mot de passe"
                            type="password"
                            required
                            hint="Minimum 8 caractères."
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
                            size="lg"
                            className="w-full"
                        >
                            Créer mon espace
                        </Button>
                    </form>

                    <p className="mt-5 text-center text-xs text-muted">
                        Déjà inscrit ?{" "}
                        <Link
                            href="/login"
                            className="font-semibold text-primary hover:underline"
                        >
                            Se connecter
                        </Link>
                    </p>
                </Card>
            </div>
        </>
    );
}
