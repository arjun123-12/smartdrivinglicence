<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $column = collect(Schema::getColumns('bookings'))->firstWhere('name', 'instructor_id');
        $type = strtolower($column['type'] ?? '');
        if (!preg_match('/^(int|bigint)(\(\d+\))?( unsigned)?$/', $type)) {
            throw new RuntimeException('Unexpected bookings.instructor_id column type.');
        }

        $foreignKey = collect(Schema::getForeignKeys('bookings'))->first(
            fn (array $key) => $key['columns'] === ['instructor_id'] && $key['foreign_table'] === 'instructors'
        );
        if ($foreignKey && strtolower($foreignKey['on_delete']) !== 'set null') {
            $name = str_replace('`', '``', $foreignKey['name']);
            DB::statement('ALTER TABLE `bookings` DROP FOREIGN KEY `'.$name.'`');
            $foreignKey = null;
        }

        if (!$column['nullable']) {
            DB::statement('ALTER TABLE `bookings` MODIFY COLUMN `instructor_id` '.$type.' NULL');
        }

        if (!Schema::hasColumn('bookings', 'instructor_name_snapshot')) {
            DB::statement('ALTER TABLE `bookings` ADD COLUMN `instructor_name_snapshot` VARCHAR(255) NULL');
        }

        if (!$foreignKey) {
            DB::statement('ALTER TABLE `bookings` ADD CONSTRAINT `bookings_instructor_history_fk` '
                .'FOREIGN KEY (`instructor_id`) REFERENCES `instructors` (`id`) ON DELETE SET NULL');
        }
    }

    public function down(): void
    {
        throw new RuntimeException('This migration cannot restore links to permanently deleted instructors.');
    }
};
