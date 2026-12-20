<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invoices', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('quotation_id')->constrained('quotations')->restrictOnDelete();
            $table->foreignId('project_id')->constrained('projects')->restrictOnDelete();
            $table->foreignId('client_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->string('reference', 50);
            $table->enum('status', ['issued', 'partially_paid', 'paid', 'cancelled'])->default('issued');
            $table->date('issue_date');
            $table->date('due_date')->nullable();
            $table->enum('display_currency', ['USD', 'CDF'])->default('USD');
            $table->decimal('exchange_rate_usd_cdf', 14, 4);
            $table->decimal('deposit_requested_pct', 6, 2)->default(0.00);
            $table->decimal('total_ht_usd', 16, 2)->default(0.00);
            $table->decimal('tax_pct', 6, 2)->default(0.00);
            $table->decimal('tax_amount_usd', 16, 2)->default(0.00);
            $table->decimal('total_ttc_usd', 16, 2)->default(0.00);
            $table->decimal('total_ttc_cdf', 20, 2)->default(0.00);
            $table->decimal('amount_paid_usd', 16, 2)->default(0.00);
            $table->decimal('balance_usd', 16, 2)->default(0.00);
            $table->text('notes')->nullable();
            $table->text('payment_terms')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->text('cancellation_reason')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['organization_id', 'reference']);
            $table->index(['organization_id', 'status']);
            $table->index(['quotation_id', 'status']);
        });

        Schema::create('invoice_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('invoice_id')->constrained('invoices')->cascadeOnDelete();
            $table->foreignId('equipment_item_id')->nullable()->constrained('equipment_items')->nullOnDelete();
            $table->string('category', 20)->default('equipment');
            $table->string('description');
            $table->string('unit', 40)->default('pièce');
            $table->decimal('quantity', 12, 3)->default(1.000);
            $table->decimal('unit_price_usd', 14, 2)->default(0.00);
            $table->decimal('line_total_usd', 16, 2)->default(0.00);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['invoice_id', 'sort_order']);
        });

        Schema::create('invoice_payments', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('invoice_id')->constrained('invoices')->cascadeOnDelete();
            $table->date('paid_at');
            $table->enum('currency', ['USD', 'CDF'])->default('USD');
            $table->decimal('amount', 20, 2);
            $table->decimal('amount_usd', 16, 2);
            $table->enum('method', ['cash', 'mobile_money', 'bank_transfer', 'cheque', 'card', 'other'])->default('cash');
            $table->string('provider', 60)->nullable();
            $table->string('transaction_reference', 120)->nullable();
            $table->boolean('is_deposit')->default(false);
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['invoice_id', 'paid_at']);
            $table->index(['organization_id', 'paid_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_payments');
        Schema::dropIfExists('invoice_items');
        Schema::dropIfExists('invoices');
    }
};
