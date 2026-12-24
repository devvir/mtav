<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A run's latest audit of a type, found without reading the run's other audits.
 */
return new class () extends Migration {
    public function up(): void
    {
        Schema::table('lottery_audits', function (Blueprint $table) {
            $table->index(['lottery_run_id', 'type', 'id']);
        });
    }

    public function down(): void
    {
        Schema::table('lottery_audits', function (Blueprint $table) {
            // The run's own index stays for the foreign key that needs one
            $table->dropIndex(['lottery_run_id', 'type', 'id']);
        });
    }
};
